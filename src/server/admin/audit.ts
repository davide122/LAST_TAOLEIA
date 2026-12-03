import "server-only";
import { z } from "zod";
import { query, transaction, type Tx } from "../db";
import type { AuditEntry } from "./review";
import type { AdminSession, PartnerSession } from "../auth/session";

export type AuditActor = (AdminSession & { role?: "admin" | "editor" }) | PartnerSession;

export function auditedTransaction<T>(actor: AuditActor | undefined, fn: (tx: Tx) => Promise<T>) {
  return transaction(async (tx) => {
    if (actor && "activityId" in actor) {
      await tx.query("SELECT id FROM activities WHERE id = $1 FOR KEY SHARE", [actor.activityId]);
      const [account] = await tx.query<{ email: string }>(
        `SELECT email FROM partner_users WHERE id = $1 AND activity_id = $2 AND session_version = $3
           AND NOT disabled AND NOT must_change_password FOR SHARE`,
        [actor.userId, actor.activityId, actor.version],
      );
      if (!account) throw new Error("Accesso partner richiesto.");
      await tx.query(
        `SELECT set_config('taoleia.actor_id', $1, true), set_config('taoleia.actor_email', $2, true),
                set_config('taoleia.actor_partner_id', $1, true)`, [String(actor.userId), account.email],
      );
    } else if (actor) await tx.query(
      `SELECT set_config('taoleia.actor_id', $1, true), set_config('taoleia.actor_email', $2, true),
              set_config('taoleia.actor_role', COALESCE((SELECT role FROM users WHERE id = $1::text::int), $3, 'admin'), true)`,
      [String(actor.userId), actor.email, actor.role ?? null],
    );
    return fn(tx);
  });
}

// A collection is one editorial field even when saving it replaces several rows.
export async function auditCollection(
  tx: Tx, entity: "activity" | "itinerary", id: number, field: "images" | "stops", before: unknown, after: unknown,
) {
  await tx.query(
    `SELECT write_admin_change('update', $1, $2, $3, $1, NULL,
              jsonb_build_object($4::text, jsonb_build_object('before', $5::jsonb, 'after', $6::jsonb)))
      WHERE $5::jsonb IS DISTINCT FROM $6::jsonb`,
    [entity, id, field === "images" ? "Immagini attività" : "Tappe itinerario", field, JSON.stringify(before), JSON.stringify(after)],
  );
}

export const AuditFilters = z.object({
  entity: z.enum(["activity", "payment", "itinerary", "keyword", "admin", "partner_user", "category", "event", "offer", "source", "feed", "closure", "booking", "outreach"]).optional().catch(undefined),
  action: z.enum(["create", "update", "delete"]).optional().catch(undefined),
  who: z.string().trim().max(254).catch(""),
  before: z.string().regex(/^\d{1,18}$/).catch(""),
});

export async function listAudit(filters: z.infer<typeof AuditFilters>, includeDetails = false) {
  return query<AuditEntry & { actor_email: string; reviewed_at: string | null; review_decision: "approve" | "undo" | null }>(
    `SELECT l.id::text, l.actor_email, COALESCE(l.actor_name, NULLIF(u.name, ''), l.actor_email) AS actor_name,
            l.actor_role, l.actor_partner_id, l.entity, l.entity_id, l.action, l.summary, l.created_at::text, l.source_table, l.subject_key,
            CASE WHEN $5 THEN l.changes END AS changes, l.reviewed_at::text, l.review_decision
       FROM admin_audit_log l LEFT JOIN users u ON l.actor_partner_id IS NULL AND u.id = l.actor_id
      WHERE ($1::text IS NULL OR l.entity = $1) AND ($2::text IS NULL OR l.action = $2)
        AND ($3 = '' OR lower(l.actor_email) = lower($3))
        AND ($4::bigint IS NULL OR l.id < $4)
      ORDER BY l.id DESC LIMIT 51`,
    [filters.entity ?? null, filters.action ?? null, filters.who, filters.before || null, includeDetails],
  );
}
