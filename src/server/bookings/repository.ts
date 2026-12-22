import "server-only";
import { z } from "zod";
import type { Lang } from "@/lib/i18n";
import type { PartnerSession } from "../auth/session";
import type { StaffSession } from "../auth/guard";
import { auditedTransaction } from "../admin/audit";
import { query, queryOne, transaction } from "../db";
import { availabilityOn } from "../availability/repository";
import type { BookingResponse, BookingFilters, BookingInput, BookingStatuses } from "./input";

export type DecisionActor =
  | { via: "partner"; session: PartnerSession }
  | { via: "backoffice"; session: StaffSession }
  | { via: "email"; expiry: number };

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
  decided_via: DecisionActor["via"] | null;
  decline_message: string | null;
  alternative_time: string | null;
  consent_at: string;
};

export type BookingForEmail = Booking & {
  activity_id: number;
  visitor_activity_name: string;
  venue_address: string | null;
  venue_phone: string | null;
  maps_url: string | null;
  latitude: number | null;
  longitude: number | null;
  link_expiry: number;
  partner_email: string | null;
  account_email: string | null;
  fallback_email: string | null;
};

const columns = `b.id, a.name AS activity_name, b.status, b.visitor_name, b.visitor_email, b.visitor_phone,
  b.booking_date::text, to_char(b.booking_time, 'HH24:MI') AS booking_time, b.party_size,
  b.notes, b.language, b.created_at::text, b.decided_at::text, b.consent_at::text,
  b.decided_via, b.decline_message, to_char(b.alternative_time, 'HH24:MI') AS alternative_time`;

export const appointment = "(b.booking_date + b.booking_time) AT TIME ZONE 'Europe/Rome'";
const linkExpiry = "LEAST(b.created_at + interval '168 hours', (b.booking_date + 1)::timestamp AT TIME ZONE 'Europe/Rome')";

export const emailColumns = `${columns}, b.activity_id,
  COALESCE(NULLIF((SELECT t.name FROM activity_translations t
    WHERE t.activity_id = a.id AND t.language_code = b.language), ''), a.name) AS visitor_activity_name,
  a.address AS venue_address, COALESCE(NULLIF(a.attributes->>'booking_phone', ''), a.phone_number) AS venue_phone,
  a.google_maps_url AS maps_url, a.latitude, a.longitude,
  floor(extract(epoch FROM ${linkExpiry}))::float8 AS link_expiry,
  a.attributes->>'booking_email' AS partner_email, a.email AS fallback_email,
  (SELECT p.email FROM partner_users p WHERE p.activity_id = b.activity_id AND NOT p.disabled ORDER BY p.id LIMIT 1) AS account_email`;

export function venueRecipient(booking: BookingForEmail) {
  return [booking.partner_email, booking.account_email, booking.fallback_email]
    .map((email) => email?.trim())
    .find((email) => z.email().safeParse(email).success) ?? null;
}

const reservable = "a.published AND a.attributes @> '{\"reservable\":true}'::jsonb";

export function getReservableActivity(activityId: number, lang: Lang) {
  return queryOne<{ id: number; name: string }>(
    `SELECT a.id, COALESCE(NULLIF(t.name, ''), a.name) AS name FROM activities a LEFT JOIN activity_translations t
         ON t.activity_id = a.id AND t.language_code = $2
      WHERE a.id = $1 AND ${reservable}`,
    [activityId, lang],
  );
}

/** What a visitor needs before sending a request: the venue phone and its booking rules. Public data only. */
export async function getBookingInfo(activityId: number) {
  const row = await queryOne<{ phone: string | null; attributes: Record<string, unknown> }>(
    `SELECT COALESCE(NULLIF(a.attributes->>'booking_phone', ''), a.phone_number) AS phone, a.attributes
       FROM activities a WHERE a.id = $1 AND ${reservable}`,
    [activityId],
  );
  if (!row) return null;
  const { booking_max_party_size: maxParty, booking_earliest_time: earliest, booking_latest_time: latest, booking_notice_hours: notice } = row.attributes;
  return {
    phone: row.phone?.trim() || null,
    maxParty: typeof maxParty === "number" ? maxParty : null,
    earliest: typeof earliest === "string" ? earliest : null,
    latest: typeof latest === "string" ? latest : null,
    noticeHours: typeof notice === "number" ? notice : null,
  };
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
        const [row] = await tx.query<BookingForEmail>(
          `WITH made AS (
             INSERT INTO bookings (activity_id, visitor_name, visitor_email, visitor_phone, booking_date,
                                   booking_time, party_size, notes, language, consent_at, request_key)
             VALUES ($1, $2, $3, $4, $5::date, $6::time, $7, $8, $9, now(), $10)
             ON CONFLICT (request_key) DO NOTHING RETURNING *
           )
           SELECT ${emailColumns}
             FROM made b JOIN activities a ON a.id = b.activity_id`,
          [activity.id, input.visitorName, input.email, input.phone || null, input.date, input.time,
            input.partySize, input.notes || null, input.language, input.requestKey],
        );
        if (row) return { status: "created" as const, booking: row, recipient: venueRecipient(row) };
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
export type ListedBooking = Booking & { decided_by: string | null; overdue: boolean };

function queryBookings(activityId: number | null, filters: Filters, limit: number | null, offset: number) {
  return query<ListedBooking>(
    `SELECT ${columns},
            (b.status = 'pending' AND b.created_at < now() - interval '2 hours') AS overdue,
            (SELECT l.actor_name FROM admin_audit_log l WHERE l.entity = 'booking' AND l.entity_id = b.id
              AND l.subject_key = b.decided_via ORDER BY l.id DESC LIMIT 1) AS decided_by
       FROM bookings b JOIN activities a ON a.id = b.activity_id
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

export async function countPendingBookings() {
  return (await queryOne<{ total: number }>("SELECT count(*)::int AS total FROM bookings WHERE status = 'pending'"))?.total ?? 0;
}

export function getBookingForLink(bookingId: number) {
  return queryOne<Pick<Booking, "id" | "activity_name" | "status" | "booking_date" | "booking_time" | "party_size">>(
    `SELECT b.id, a.name AS activity_name, b.status, b.booking_date::text,
            to_char(b.booking_time, 'HH24:MI') AS booking_time, b.party_size
       FROM bookings b JOIN activities a ON a.id = b.activity_id
      WHERE b.id = $1 AND ${linkExpiry} > clock_timestamp()`,
    [bookingId],
  );
}

export function decideBooking(actor: DecisionActor, bookingId: number, response: BookingResponse) {
  const session = actor.via === "email" ? undefined : actor.session;
  const activityId = actor.via === "partner" ? actor.session.activityId : null;
  const expiry = actor.via === "email" ? actor.expiry : null;
  const declined = response.decision === "declined";
  return auditedTransaction(session, async (tx) => {
    const [booking] = await tx.query<BookingForEmail>(
      `UPDATE bookings b SET status = $3, decided_at = clock_timestamp(), decided_via = $4,
              decline_message = $5, alternative_time = $6::time
         FROM activities a
        WHERE b.id = $1 AND ($2::int IS NULL OR b.activity_id = $2) AND b.status = 'pending'
          AND b.booking_date >= (clock_timestamp() AT TIME ZONE 'Europe/Rome')::date
          AND ($7::float8 IS NULL OR (LEAST(to_timestamp($7), ${linkExpiry}) > clock_timestamp()))
          AND a.id = b.activity_id
        RETURNING ${emailColumns}`,
      [bookingId, activityId, response.decision, actor.via, declined ? response.message || null : null,
        declined ? response.alternativeTime || null : null, expiry],
    );
    if (!booking) return null;
    await tx.query(
      `INSERT INTO admin_audit_log (actor_id, actor_email, actor_name, actor_role, actor_partner_id,
           action, entity, entity_id, summary, source_table, subject_key, changes, reviewed_at)
       VALUES ($1, COALESCE(NULLIF(current_setting('taoleia.actor_email', true), ''), ''),
           CASE $2 WHEN 'email' THEN 'Titolare del link'
                   WHEN 'partner' THEN (SELECT name FROM partner_users WHERE id = $1)
                   ELSE (SELECT COALESCE(NULLIF(name, ''), email) FROM users WHERE id = $1) END,
           $3, $4, 'update', 'booking', $5, $6, 'bookings', $2,
           jsonb_build_object('status', jsonb_build_object('before', 'pending', 'after', $7::text)), now())`,
      [session?.userId ?? 0, actor.via, actor.via === "backoffice" ? actor.session.role : null,
        actor.via === "partner" ? actor.session.userId : null, booking.id,
        declined ? "Prenotazione rifiutata" : "Prenotazione confermata", response.decision],
    );
    return booking;
  });
}
