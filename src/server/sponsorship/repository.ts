import "server-only";
import { query } from "../db";
import { sponsorshipWeight, type DatedPayment } from "./score";

export async function getSponsorshipWeights(ids: number[], today: string): Promise<Map<number, number>> {
  if (!ids.length) return new Map();

  let rows: (DatedPayment & { activity_id: number })[];
  try {
    rows = await query<DatedPayment & { activity_id: number }>(
      `SELECT activity_id, amount_cents, period_start::text, period_end::text
         FROM verified_activity_payments
        WHERE activity_id = ANY($1::int[]) AND currency = 'EUR'
          AND $2::date BETWEEN period_start AND period_end`,
      [ids, today],
    );
  } catch (err) {
    // Code can reach a database before its migration (002) has run. Sponsorship is a
    // tie-breaker: without it, answers stay correct, so degrade to "no boost" rather than fail.
    if ((err as { code?: string }).code === "42P01") {
      console.warn("[sponsorship] verified_activity_payments missing: run db/migrations/005_staff_review.sql");
      return new Map(ids.map((id) => [id, 0]));
    }
    throw err;
  }

  const payments = new Map<number, DatedPayment[]>();
  for (const row of rows) {
    const group = payments.get(row.activity_id);
    if (group) group.push(row);
    else payments.set(row.activity_id, [row]);
  }
  return new Map(ids.map((id) => [id, sponsorshipWeight(payments.get(id) ?? [], today)]));
}
