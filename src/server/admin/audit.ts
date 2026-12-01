import "server-only";
import { z } from "zod";
import { query, transaction, type Tx } from "../db";
import type { AdminSession } from "../auth/session";

export function auditedTransaction<T>(actor: (AdminSession & { role?: "admin" | "editor" }) | undefined, fn: (tx: Tx) => Promise<T>) {
  return transaction(async (tx) => {
    if (actor) await tx.query(
      `SELECT set_config('taoleia.actor_id', $1, true), set_config('taoleia.actor_email', $2, true),
              set_config('taoleia.actor_role', COALESCE($3, (SELECT role FROM users WHERE id = $1::text::int), 'admin'), true)`,
      [String(actor.userId), actor.email, actor.role ?? null],
    );
    return fn(tx);
  });
}

export const AuditFilters = z.object({
  entity: z.enum(["activity", "payment", "itinerary", "keyword", "admin", "partner_user", "category"]).optional().catch(undefined),
  action: z.enum(["create", "update", "delete"]).optional().catch(undefined),
  who: z.string().trim().max(254).catch(""),
  before: z.string().regex(/^\d{1,18}$/).catch(""),
});

export async function listAudit(filters: z.infer<typeof AuditFilters>) {
  return query<{
    id: string; actor_email: string; entity: string; entity_id: number; action: string; summary: string; created_at: string;
  }>(
    `SELECT id::text, actor_email, entity, entity_id, action, summary, created_at::text
       FROM admin_audit_log
      WHERE ($1::text IS NULL OR entity = $1) AND ($2::text IS NULL OR action = $2)
        AND ($3 = '' OR lower(actor_email) = lower($3))
        AND ($4::bigint IS NULL OR id < $4)
      ORDER BY admin_audit_log.id DESC LIMIT 51`,
    [filters.entity ?? null, filters.action ?? null, filters.who, filters.before || null],
  );
}
