import "server-only";
import { query } from "./db";

/**
 * Enforces the retention periods promised in the privacy policy (/privacy).
 * Run daily by the Vercel cron (see vercel.json). Every step is independent
 * and idempotent; a table that does not exist yet is skipped.
 */

export const RETENTION = {
  bookingDays: 180, // after the booking date
  conversationMonths: 24,
  leadMonths: 24,
} as const;

type StepResult = { step: string; rows: number } | { step: string; skipped: string };

async function step(name: string, sql: string, params: unknown[] = []): Promise<StepResult> {
  try {
    const rows = await query(sql, params);
    return { step: name, rows: rows.length };
  } catch (err) {
    if ((err as { code?: string }).code === "42P01") return { step: name, skipped: "table missing" };
    throw err;
  }
}

export async function runRetention(): Promise<StepResult[]> {
  return [
    // Bookings: personal data removed, the booking itself kept so partner statistics stay true.
    await step(
      "bookings_anonymized",
      `UPDATE bookings
          SET visitor_name = '[rimosso]', visitor_email = '[rimosso]', visitor_phone = NULL, notes = NULL,
              decline_message = NULL
        WHERE booking_date <= (now() AT TIME ZONE 'Europe/Rome')::date - $1::int
          AND visitor_email <> '[rimosso]'
        RETURNING id`,
      [RETENTION.bookingDays],
    ),
    // Conversations: messages are removed with them (ON DELETE CASCADE).
    await step(
      "conversations_deleted",
      `DELETE FROM conversations WHERE start_time < now() - make_interval(months => $1) RETURNING id`,
      [RETENTION.conversationMonths],
    ),
    await step(
      "leads_deleted",
      `DELETE FROM partner_leads WHERE created_at < now() - make_interval(months => $1) RETURNING id`,
      [RETENTION.leadMonths],
    ),
  ];
}
