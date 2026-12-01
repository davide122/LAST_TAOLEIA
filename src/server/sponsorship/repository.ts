import "server-only";
import { query } from "../db";
import { sponsorshipWeight, type DatedPayment } from "./score";

export async function getSponsorshipWeights(ids: number[], today: string): Promise<Map<number, number>> {
  if (!ids.length) return new Map();

  const rows = await query<DatedPayment & { activity_id: number }>(
    `SELECT activity_id, amount_cents, period_start::text, period_end::text
       FROM activity_payments
      WHERE activity_id = ANY($1::int[]) AND currency = 'EUR'
        AND $2::date BETWEEN period_start AND period_end`,
    [ids, today],
  );

  const payments = new Map<number, DatedPayment[]>();
  for (const row of rows) {
    const group = payments.get(row.activity_id);
    if (group) group.push(row);
    else payments.set(row.activity_id, [row]);
  }
  return new Map(ids.map((id) => [id, sponsorshipWeight(payments.get(id) ?? [], today)]));
}
