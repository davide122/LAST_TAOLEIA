import "server-only";
import { auditedTransaction } from "./audit";
import type { AdminSession } from "../auth/session";
import { z } from "zod";
import { planByLabel } from "@/lib/plans";
import { query, queryOne, type Tx } from "../db";
import { sponsorshipWeight, type DatedPayment } from "../sponsorship/score";

const POSTGRES_INT_MAX = 2_147_483_647;
export const EXPIRY_WINDOW_DAYS = 30;
export const PaymentReferenceId = z.number().int().positive().max(POSTGRES_INT_MAX);
export const SponsorshipFilter = z.enum(["active", "expiring", "expired"]);
export type SponsorshipFilter = z.infer<typeof SponsorshipFilter>;

const paymentDate = z.iso.date("Inserisci una data valida.").refine((date) => date >= "0001-01-01", "Inserisci una data valida.");
const amountMessage = "Inserisci un importo positivo con al massimo due decimali.";

export const PaymentInput = z.object({
  amount: z.string(amountMessage).trim().regex(/^(?:\d{1,8}(?:[.,]\d{1,2})?|[.,]\d{1,2})$/, amountMessage)
    .transform((amount) => {
      const [euros, decimals = ""] = amount.split(/[.,]/);
      return Number(euros) * 100 + Number(decimals.padEnd(2, "0"));
    })
    .refine((cents) => cents > 0 && cents <= POSTGRES_INT_MAX, amountMessage),
  paid_at: paymentDate,
  period_start: paymentDate,
  period_end: paymentDate,
  plan: z.string().trim().max(50, "Il piano può contenere al massimo 50 caratteri.").optional().transform((value) => value || null),
  notes: z.string().trim().max(2000, "Le note possono contenere al massimo 2000 caratteri.").optional().transform((value) => value || null),
}).refine(({ period_start, period_end }) => period_end >= period_start, {
  path: ["period_end"],
  message: "La fine del periodo deve coincidere con l’inizio o essere successiva.",
});
export type PaymentInput = z.infer<typeof PaymentInput>;
export const CreationPaymentInput = PaymentInput
  .refine((payment) => planByLabel(payment.plan) !== undefined, { path: ["plan"], message: "Scegli il pacchetto acquistato dall’attività." })
  // Stored with the price list's own spelling ("plus" -> "Plus").
  .transform((payment) => ({ ...payment, plan: planByLabel(payment.plan)!.label }));

export type SponsorshipDates = { active_until: string | null; expired_on: string | null };

export type ActivityPayment = DatedPayment & {
  id: number;
  currency: string;
  paid_at: string;
  plan: string | null;
  notes: string | null;
  recorded_by: string | null;
  verified: boolean;
};

export async function hasVerifiedPayment(activityId: number, activeOn: string | null, tx?: Tx) {
  const rows = await (tx?.query ?? query)(
    `SELECT p.id FROM verified_activity_payments p
      WHERE p.activity_id = $1 AND p.currency = 'EUR' AND p.amount_cents > 0
        AND ($2::date IS NULL OR $2 BETWEEN p.period_start AND p.period_end)
      ORDER BY p.id LIMIT 1 ${tx ? "FOR SHARE" : ""}`,
    [activityId, activeOn],
  );
  return rows.length > 0;
}

/** One row per activity, with $1 bound to the current date in Taormina. */
export const SPONSORSHIP_DATES_SQL = `
  SELECT activity_id,
         MAX(period_end) FILTER (WHERE $1::date BETWEEN period_start AND period_end) AS active_until,
         MAX(period_end) FILTER (WHERE period_end < $1::date) AS expired_on
    FROM verified_activity_payments
   GROUP BY activity_id
`;

export async function getActivitySponsorship(activityId: number, today: string) {
  const payments = await query<ActivityPayment>(
    `SELECT p.id, p.amount_cents, p.currency, p.paid_at::text, p.period_start::text, p.period_end::text,
            p.plan, p.notes, (p.verified_at IS NOT NULL OR NOT p.verification_required) AS verified,
            COALESCE(NULLIF(u.name, ''), u.email) AS recorded_by
       FROM activity_payments p
       LEFT JOIN users u ON u.id = p.created_by
      WHERE p.activity_id = $1
      ORDER BY p.paid_at DESC, p.id DESC`,
    [activityId],
  );
  const dates: SponsorshipDates = { active_until: null, expired_on: null };
  for (const payment of payments) {
    if (!payment.verified) continue;
    if (payment.period_end < today && (!dates.expired_on || payment.period_end > dates.expired_on)) {
      dates.expired_on = payment.period_end;
    }
    if (payment.period_start <= today && today <= payment.period_end && (!dates.active_until || payment.period_end > dates.active_until)) {
      dates.active_until = payment.period_end;
    }
  }
  return { payments, dates, weight: sponsorshipWeight(payments.filter((payment) => payment.verified && payment.currency === "EUR"), today) };
}

export async function insertActivityPayment(tx: Tx, activityId: number, createdBy: number, input: PaymentInput) {
  await tx.query(
    `INSERT INTO activity_payments (activity_id, amount_cents, paid_at, period_start, period_end, plan, notes, created_by)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
    [activityId, input.amount, input.paid_at, input.period_start, input.period_end, input.plan, input.notes, createdBy],
  );
}

export async function addActivityPayment(activityId: number, createdBy: number, input: PaymentInput, actor?: AdminSession): Promise<void> {
  await auditedTransaction(actor, async (tx) => {
    const [recorder] = await tx.query<{ role: string }>("SELECT role FROM users WHERE id = $1 FOR SHARE", [createdBy]);
    if (recorder?.role !== "admin" || (actor && actor.userId !== createdBy)) throw new Error("Permessi insufficienti.");
    await insertActivityPayment(tx, activityId, createdBy, input);
  });
}

export async function updateActivityPayment(activityId: number, paymentId: number, input: PaymentInput, actor: AdminSession) {
  const rows = await auditedTransaction(actor, (tx) => tx.query(
    `UPDATE activity_payments
        SET amount_cents = $3, paid_at = $4, period_start = $5, period_end = $6, plan = $7, notes = $8
      WHERE activity_id = $1 AND id = $2 AND currency = 'EUR'
        AND (verified_at IS NOT NULL OR NOT verification_required) RETURNING id`,
    [activityId, paymentId, input.amount, input.paid_at, input.period_start, input.period_end, input.plan, input.notes],
  ));
  return rows.length > 0;
}

export async function deleteActivityPayment(activityId: number, paymentId: number, actor?: AdminSession): Promise<void> {
  await auditedTransaction(actor, async (tx) => {
    if (actor) await tx.query(
      `UPDATE admin_audit_log l SET reviewed_at = now(), reviewed_by = $3, review_decision = 'undo'
        WHERE l.entity = 'payment' AND l.entity_id = $2 AND l.actor_role = 'editor' AND l.reviewed_at IS NULL
          AND EXISTS (SELECT 1 FROM activity_payments WHERE id = $2 AND activity_id = $1)`,
      [activityId, paymentId, actor.userId],
    );
    await tx.query("DELETE FROM activity_payments WHERE activity_id = $1 AND id = $2", [activityId, paymentId]);
  });
}

export async function getSponsorshipOverview(today: string) {
  const [totals, expiring] = await Promise.all([
    queryOne<{ month_cents: string; year_cents: string; active_count: number }>(
      `SELECT COALESCE(SUM(amount_cents) FILTER (WHERE paid_at >= date_trunc('month', $1::date)::date), 0)::text AS month_cents,
              COALESCE(SUM(amount_cents), 0)::text AS year_cents,
              (SELECT COUNT(DISTINCT activity_id)::int FROM verified_activity_payments
                WHERE $1::date BETWEEN period_start AND period_end) AS active_count
         FROM verified_activity_payments
        WHERE currency = 'EUR' AND paid_at BETWEEN date_trunc('year', $1::date)::date AND $1::date`,
      [today],
    ),
    query<{ id: number; name: string; active_until: string }>(
      `WITH sponsorship AS (${SPONSORSHIP_DATES_SQL})
       SELECT a.id, a.name, s.active_until::text
         FROM sponsorship s JOIN activities a ON a.id = s.activity_id
        WHERE s.active_until <= $1::date + $2::int
        ORDER BY s.active_until, a.name, a.id`,
      [today, EXPIRY_WINDOW_DAYS],
    ),
  ]);
  return {
    monthCents: Number(totals?.month_cents ?? 0),
    yearCents: Number(totals?.year_cents ?? 0),
    activeCount: totals?.active_count ?? 0,
    expiring,
  };
}
