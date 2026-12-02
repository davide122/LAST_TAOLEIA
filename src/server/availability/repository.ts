import "server-only";
import type { Availability } from "@/lib/availability";
import { z } from "zod";
import { auditedTransaction, type AuditActor } from "../admin/audit";
import { query, type Tx } from "../db";
import { dateInRome } from "../sponsorship/dates";

const date = z.iso.date().refine((value) => value >= dateInRome(), "Scegli una data da oggi in poi.");
const reason = z.string().trim().max(160).transform((value) => value || null).default(null);
export const Weekday = z.coerce.number().int().min(1).max(7);
export const ClosureInput = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("closed"), starts_on: date, ends_on: date, reason }).refine(
    ({ starts_on, ends_on }) => ends_on >= starts_on,
    { path: ["ends_on"], message: "La fine deve coincidere con l’inizio o essere successiva." },
  ),
  z.object({ kind: z.literal("full"), starts_on: date }),
  z.object({ kind: z.literal("tonight") }),
  z.object({ kind: z.literal("weekly"), weekdays: z.array(Weekday).max(7) }),
]);

export type Closure = {
  id: number;
  kind: "closed" | "full" | "weekly";
  starts_on: string | null;
  ends_on: string | null;
  weekday: number | null;
  reason: string | null;
};

export function listClosures(activityId: number, today = dateInRome()) {
  return query<Closure>(
    `SELECT id, kind, starts_on::text, ends_on::text, weekday, reason FROM activity_closures
      WHERE activity_id = $1 AND (kind = 'weekly' OR ends_on >= $2::date)
      ORDER BY starts_on NULLS FIRST, weekday, id`, [activityId, today],
  );
}

export async function availabilityOn(activityIds: number[], date: string, tx: Tx = { query }) {
  if (!activityIds.length) return new Map<number, Availability>();
  const rows = await tx.query<{ activity_id: number; kind: Closure["kind"]; reason: string | null }>(
    `SELECT DISTINCT ON (activity_id) activity_id, kind, reason FROM activity_closures
      WHERE activity_id = ANY($1::int[]) AND
            ($2::date BETWEEN starts_on AND ends_on OR weekday = extract(isodow FROM $2::date))
      ORDER BY activity_id, CASE kind WHEN 'closed' THEN 0 WHEN 'weekly' THEN 1 ELSE 2 END,
               reason IS NULL, id DESC`, [activityIds, date],
  );
  return new Map<number, Availability>(rows.map(({ activity_id, kind, reason }) =>
    [activity_id, kind === "full" ? { status: "full" } : { status: "closed", reason }],
  ));
}

function canManageActivity(actor: AuditActor, activityId: number) {
  return !("activityId" in actor) || actor.activityId === activityId;
}

export async function saveClosure(actor: AuditActor, activityId: number, data: z.infer<typeof ClosureInput>) {
  if (!canManageActivity(actor, activityId)) return false;
  return auditedTransaction(actor, async (tx) => {
    // Booking creation takes a shared lock on this same row before checking availability.
    const [activity] = await tx.query("SELECT id FROM activities WHERE id = $1 FOR NO KEY UPDATE", [activityId]);
    if (!activity) return false;
    if (data.kind === "weekly") {
      await tx.query(
        "DELETE FROM activity_closures WHERE activity_id = $1 AND kind = 'weekly' AND weekday <> ALL($2::smallint[])",
        [activityId, data.weekdays],
      );
      await tx.query(
        `INSERT INTO activity_closures (activity_id, kind, weekday)
           SELECT $1, 'weekly', weekday FROM unnest($2::smallint[]) AS weekday ON CONFLICT DO NOTHING`,
        [activityId, data.weekdays],
      );
    } else {
      const start = data.kind === "tonight" ? dateInRome() : data.starts_on;
      const end = data.kind === "closed" ? data.ends_on : start;
      const reason = data.kind === "closed" ? data.reason : null;
      await tx.query(
        `INSERT INTO activity_closures (activity_id, kind, starts_on, ends_on, reason)
           SELECT $1, $2, $3::date, $4::date, $5::text
            WHERE NOT EXISTS (SELECT 1 FROM activity_closures WHERE activity_id = $1 AND kind = $2
               AND starts_on = $3::date AND ends_on = $4::date AND reason IS NOT DISTINCT FROM $5::text)`,
        [activityId, data.kind === "closed" ? "closed" : "full", start, end, reason],
      );
    }
    return true;
  });
}

export async function removeClosure(actor: AuditActor, activityId: number, id: number) {
  if (!canManageActivity(actor, activityId)) return false;
  return auditedTransaction(actor, async (tx) => {
    await tx.query("SELECT id FROM activities WHERE id = $1 FOR NO KEY UPDATE", [activityId]);
    const rows = await tx.query("DELETE FROM activity_closures WHERE activity_id = $1 AND id = $2 RETURNING id", [activityId, id]);
    return rows.length > 0;
  });
}
