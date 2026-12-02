import "server-only";
import { z } from "zod";
import type { Lang } from "@/lib/i18n";
import type { PartnerSession } from "../auth/session";
import { query, queryOne, transaction } from "../db";
import { availabilityOn } from "../availability/repository";
import type { BookingDecision, BookingFilters, BookingInput, BookingStatuses } from "./input";

export type Booking = {
  id: number;
  activity_name: string;
  status: z.infer<typeof BookingStatuses>;
  visitor_name: string;
  visitor_email: string;
  visitor_phone: string | null;
  booking_date: string;
  booking_time: string;
  party_size: number;
  notes: string | null;
  language: Lang;
  created_at: string;
  decided_at: string | null;
  consent_at: string;
};

const columns = `b.id, a.name AS activity_name, b.status, b.visitor_name, b.visitor_email, b.visitor_phone,
  b.booking_date::text, to_char(b.booking_time, 'HH24:MI') AS booking_time, b.party_size,
  b.notes, b.language, b.created_at::text, b.decided_at::text, b.consent_at::text`;

const reservable = "a.published AND a.attributes @> '{\"reservable\":true}'::jsonb";

export function getReservableActivity(activityId: number, lang: Lang) {
  return queryOne<{ id: number; name: string }>(
    `SELECT a.id, COALESCE(NULLIF(t.name, ''), a.name) AS name FROM activities a LEFT JOIN activity_translations t
         ON t.activity_id = a.id AND t.language_code = $2
      WHERE a.id = $1 AND ${reservable}`,
    [activityId, lang],
  );
}

export async function getBookingAvailability(activityId: number, date: string) {
  const activity = await queryOne(`SELECT a.id FROM activities a WHERE a.id = $1 AND ${reservable}`, [activityId]);
  if (!activity) return null;
  return (await availabilityOn([activityId], date)).get(activityId) ?? { status: "open" as const };
}

export async function createBooking(input: z.infer<typeof BookingInput>) {
  return transaction(async (tx) => {
    const [activity] = await tx.query<{
      id: number; attributes: Record<string, unknown>; lead_hours: number;
    }>(
      `SELECT a.id, a.attributes, extract(epoch FROM (
          (($2::date + $3::time) AT TIME ZONE 'Europe/Rome') - clock_timestamp()
        ))::float8 / 3600 AS lead_hours
         FROM activities a WHERE a.id = $1 AND ${reservable} FOR SHARE`,
      [input.activityId, input.date, input.time],
    );
    let rejection: "unavailable" | "closed" | "full" | "partySize" | "bookingTime" | "notice" = "unavailable";
    if (activity) {
      const availability = (await availabilityOn([activity.id], input.date, tx)).get(activity.id);
      const { booking_max_party_size, booking_earliest_time, booking_latest_time, booking_notice_hours } = activity.attributes;
      if (availability && availability.status !== "open") rejection = availability.status;
      else if (typeof booking_max_party_size === "number" && input.partySize > booking_max_party_size) rejection = "partySize";
      else if ((typeof booking_earliest_time === "string" && input.time < booking_earliest_time) ||
               (typeof booking_latest_time === "string" && input.time > booking_latest_time)) rejection = "bookingTime";
      else if (typeof booking_notice_hours === "number" && activity.lead_hours < booking_notice_hours) rejection = "notice";
      else {
        const [row] = await tx.query<Booking & { partner_email: string | null; account_email: string | null; fallback_email: string | null }>(
          `WITH made AS (
             INSERT INTO bookings (activity_id, visitor_name, visitor_email, visitor_phone, booking_date,
                                   booking_time, party_size, notes, language, consent_at, request_key)
             VALUES ($1, $2, $3, $4, $5::date, $6::time, $7, $8, $9, now(), $10)
             ON CONFLICT (request_key) DO NOTHING RETURNING *
           )
           SELECT ${columns}, a.attributes->>'booking_email' AS partner_email, a.email AS fallback_email,
                  (SELECT p.email FROM partner_users p WHERE p.activity_id = b.activity_id AND NOT p.disabled ORDER BY p.id LIMIT 1) AS account_email
             FROM made b JOIN activities a ON a.id = b.activity_id`,
          [activity.id, input.visitorName, input.email, input.phone || null, input.date, input.time,
            input.partySize, input.notes || null, input.language, input.requestKey],
        );
        if (row) {
          const recipient = [row.partner_email, row.account_email, row.fallback_email]
            .find((email) => z.email().safeParse(email).success);
          return { status: "created" as const, booking: row, recipient: recipient ?? null };
        }
      }
    }
    const [replay] = await tx.query(
      "SELECT id FROM bookings WHERE request_key = $1 AND activity_id = $2 AND visitor_email = $3",
      [input.requestKey, input.activityId, input.email],
    );
    return replay ? { status: "replay" as const } : { status: rejection };
  });
}

type Filters = z.infer<typeof BookingFilters>;
export const BOOKING_PAGE_SIZE = 30;

function queryBookings(activityId: number | null, filters: Filters, limit: number | null, offset: number) {
  return query<Booking>(
    `SELECT ${columns} FROM bookings b JOIN activities a ON a.id = b.activity_id
      WHERE ${activityId === null ? "$1::int IS NULL" : "b.activity_id = $1"}
        AND ($2::text IS NULL OR b.status = $2)
        AND ($3::date IS NULL OR b.booking_date >= $3)
        AND ($4::date IS NULL OR b.booking_date <= $4)
      ORDER BY ${activityId === null || limit === null ? "" : "(b.booking_date = (now() AT TIME ZONE 'Europe/Rome')::date) DESC,"}
               b.booking_date DESC, b.id DESC LIMIT $5 OFFSET $6`,
    [activityId, filters.status ?? null, filters.from ?? null, filters.to ?? null, limit, offset],
  );
}

export function listPartnerBookings(session: PartnerSession, filters: Filters, exportAll = false) {
  return queryBookings(session.activityId, filters, exportAll ? null : BOOKING_PAGE_SIZE + 1,
    exportAll ? 0 : (filters.page - 1) * BOOKING_PAGE_SIZE);
}

export function listAdminBookings(filters: Filters) {
  return queryBookings(null, filters, BOOKING_PAGE_SIZE + 1, (filters.page - 1) * BOOKING_PAGE_SIZE);
}

export function decideBooking(session: PartnerSession, bookingId: number, decision: z.infer<typeof BookingDecision>) {
  return queryOne<Booking>(
    `UPDATE bookings b SET status = $3, decided_at = now()
       FROM activities a
      WHERE b.id = $1 AND b.activity_id = $2 AND b.status = 'pending' AND a.id = b.activity_id
      RETURNING ${columns}`,
    [bookingId, session.activityId, decision],
  );
}
