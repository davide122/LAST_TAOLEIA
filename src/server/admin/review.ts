import "server-only";
import { cache } from "react";
import { z } from "zod";
import { query, queryOne, type Tx } from "../db";
import type { StaffSession } from "../auth/guard";
import { isCommercialPlace, type PlaceAttributes, type PlaceKind } from "@/lib/place-kinds";
import { hasVerifiedPayment } from "./sponsorship";
import { ActivityPaymentError, readActivityImages, replaceActivityImages, requireActivityPayment } from "./activities";
import { auditCollection, auditedTransaction } from "./audit";

export const AuditId = z.string().regex(/^[1-9]\d{0,18}$/).refine((id) => id.length < 19 || id <= "9223372036854775807");

export type AuditEntry = {
  id: string;
  actor_name: string;
  actor_role: "admin" | "editor" | null;
  actor_partner_id: number | null;
  entity: string;
  entity_id: number;
  source_table: string | null;
  subject_key: string | null;
  summary: string;
  action: "create" | "update" | "delete";
  changes: Record<string, unknown> | null;
  created_at: string;
};

const AUDIT_ENTRY_COLUMNS = `l.id::text, COALESCE(l.actor_name, NULLIF(u.name, ''), l.actor_email) AS actor_name,
  l.actor_role, l.actor_partner_id, l.entity, l.entity_id, l.source_table, l.subject_key, l.summary, l.action, l.changes, l.created_at::text`;
const pending = "(l.actor_role = 'editor' OR l.actor_partner_id IS NOT NULL) AND l.reviewed_at IS NULL";
const pageSize = 25;

export const countPendingReview = cache(async () => (
  (await queryOne<{ total: number }>(`SELECT count(*)::int AS total FROM admin_audit_log l WHERE ${pending}`))?.total ?? 0
));

export async function listPendingReview(before?: string) {
  const entries = await query<AuditEntry & { activity_id: number | null; subject_name: string | null }>(
    `SELECT ${AUDIT_ENTRY_COLUMNS}, a.id AS activity_id,
            COALESCE(e.title, o.title, s.name, a.name, i.title, k.keyword,
                     CASE WHEN l.entity = 'category' THEN l.subject_key END) AS subject_name
       FROM admin_audit_log l
       LEFT JOIN users u ON l.actor_partner_id IS NULL AND u.id = l.actor_id
       LEFT JOIN activity_payments p ON l.entity = 'payment' AND p.id = l.entity_id
       LEFT JOIN activity_offers o ON l.entity = 'offer' AND o.id = l.entity_id
       LEFT JOIN activity_closures c ON l.entity = 'closure' AND c.id = l.entity_id
       LEFT JOIN taormina_events e ON l.entity = 'event' AND e.id = l.entity_id
       LEFT JOIN traffic_sources s ON l.entity = 'source' AND s.id = l.entity_id
       LEFT JOIN activities a ON a.id = CASE WHEN l.entity = 'activity' THEN l.entity_id
                                            WHEN l.entity = 'offer' THEN COALESCE(o.activity_id, (l.changes->>'activity_id')::int)
                                            WHEN l.entity = 'closure' THEN COALESCE(c.activity_id, (l.changes->>'activity_id')::int)
                                            ELSE p.activity_id END
       LEFT JOIN itineraries i ON l.entity = 'itinerary' AND i.id = l.entity_id
       LEFT JOIN keywords k ON l.entity = 'keyword' AND k.id = l.entity_id
      WHERE ${pending} AND ($1::bigint IS NULL OR l.id < $1)
      ORDER BY l.id DESC LIMIT $2`,
    [before ?? null, pageSize + 1],
  );
  return { entries: entries.slice(0, pageSize), next: entries.length > pageSize ? entries[pageSize - 1]?.id : undefined };
}

export async function activityHistory(id: number, before?: string) {
  const entries = await query<AuditEntry>(
    `SELECT ${AUDIT_ENTRY_COLUMNS} FROM admin_audit_log l LEFT JOIN users u ON l.actor_partner_id IS NULL AND u.id = l.actor_id
      WHERE l.entity = 'activity' AND l.entity_id = $1 AND ($2::bigint IS NULL OR l.id < $2)
      ORDER BY l.id DESC LIMIT $3`,
    [id, before ?? null, pageSize + 1],
  );
  return { entries: entries.slice(0, pageSize), next: entries.length > pageSize ? entries[pageSize - 1]?.id : undefined };
}

export async function activityAuthorship(id: number) {
  const rows = await query<{ moment: "create" | "update"; name: string; date: string; archived: boolean }>(
    `SELECT DISTINCT ON (moment)
            CASE WHEN l.action = 'create' AND (l.source_table = 'activities' OR l.source_table IS NULL)
                 THEN 'create' ELSE 'update' END AS moment,
            (l.action = 'create' AND l.source_table = 'activities' AND l.actor_role = 'editor'
              AND l.review_decision IS NOT DISTINCT FROM 'undo') AS archived,
            COALESCE(l.actor_name, NULLIF(u.name, ''), l.actor_email) AS name, l.created_at::text AS date
       FROM admin_audit_log l LEFT JOIN users u ON l.actor_partner_id IS NULL AND u.id = l.actor_id
      WHERE l.entity = 'activity' AND l.entity_id = $1
      ORDER BY moment, l.id DESC`,
    [id],
  );
  return { created: rows.find((row) => row.moment === "create"), updated: rows.find((row) => row.moment === "update") };
}

export class ReviewError extends Error {}

const activityText = [
  "name", "category", "email", "address", "phone_number", "website", "description", "audio_guide_text",
  "menu", "prices", "opening_hours", "ticket_info", "offers", "specialties", "proposals",
];
const translationText = ["name", "description", "menu", "prices", "audio_guide_text"];

const restorationRules: Record<string, { fields: string[]; where: string }> = {
  activities: {
    fields: [...activityText, "google_maps_url", "latitude", "longitude", "kind", "attributes"],
    where: "target.id = $1 AND $2::text IS NULL",
  },
  activity_translations: {
    fields: translationText, where: "target.activity_id = $1 AND target.language_code = $2",
  },
  itineraries: {
    fields: ["title", "description", "cover_image", "published", "audience", "duration_label"],
    where: "target.id = $1 AND $2::text IS NULL",
  },
  taormina_events: {
    fields: ["title", "description", "category", "starts_at", "ends_at", "venue_name", "activity_id", "address",
      "latitude", "longitude", "image_url", "ticket_url", "price_label", "published", "sponsored", "translations"],
    where: "target.id = $1 AND $2::text IS NULL",
  },
  activity_offers: {
    fields: ["title", "description", "code", "valid_from", "valid_to", "max_redemptions", "active", "translations", "discount_label", "weekdays"],
    where: "target.id = $1 AND $2::text IS NULL",
  },
  keywords: {
    fields: ["keyword", "category"], where: "target.id = $1 AND $2::text IS NULL",
  },
  keyword_translations: {
    fields: ["keyword"], where: "target.keyword_id = $1 AND target.language_code = $2",
  },
};

function reversibleFields(entry: AuditEntry, textOnly = false) {
  if (entry.action !== "update" || !entry.source_table || !entry.changes) return [];
  const allowed = textOnly
    ? entry.source_table === "activities" ? activityText : entry.source_table === "activity_translations" ? translationText : []
    : restorationRules[entry.source_table]?.fields ?? [];
  const fields = Object.keys(entry.changes);
  if (!textOnly && fields.some((field) => !allowed.includes(field))) return [];
  return fields.filter((field) => allowed.includes(field));
}

export function canRestoreActivityText(entry: AuditEntry) {
  return entry.entity === "activity" && reversibleFields(entry, true).length > 0;
}

export function isNewActivity(entry: AuditEntry) {
  return entry.source_table === "activities" && entry.action === "create";
}

export function isNewPayment(entry: AuditEntry) {
  return entry.source_table === "activity_payments" && entry.action === "create";
}

function isImageChange(entry: AuditEntry) {
  return entry.source_table === "activity" && entry.action === "update" && Boolean(entry.changes?.images);
}

const translationTables = {
  activity_translations: "target.activity_id = $1::int AND target.language_code = $2",
  keyword_translations: "target.keyword_id = $1::int AND target.language_code = $2",
  category_translations: "target.category_name = $1 AND target.language_code = $2",
};

function isNewTranslation(entry: AuditEntry): entry is AuditEntry & { source_table: keyof typeof translationTables } {
  return entry.action === "create" && entry.source_table !== null && Object.hasOwn(translationTables, entry.source_table);
}

const editorialCreations = {
  taormina_events: "",
  activity_offers: "AND target.redemptions = 0",
  activity_closures: "",
  traffic_sources: "AND NOT EXISTS (SELECT 1 FROM conversations WHERE source = target.slug)",
};

function isEditorialCreation(entry: AuditEntry): entry is AuditEntry & { source_table: keyof typeof editorialCreations } {
  return entry.action === "create" && entry.source_table !== null && Object.hasOwn(editorialCreations, entry.source_table);
}

async function undoEditorialCreation(tx: Tx, entry: AuditEntry & { source_table: keyof typeof editorialCreations }) {
  const table = entry.source_table;
  const rows = await tx.query(
    `DELETE FROM ${table} AS target
      WHERE target.id = $1 AND audit_safe_row(to_jsonb(target)) = $2::jsonb ${editorialCreations[table]}
      RETURNING id`,
    [entry.entity_id, JSON.stringify(entry.changes)],
  );
  if (!rows.length) throw new ReviewError("L’elemento è stato modificato, rimosso o già utilizzato.");
}

export function isPartnerOffer(entry: AuditEntry) {
  return entry.actor_partner_id !== null && entry.source_table === "activity_offers" && entry.action === "create";
}

export function canUndo(entry: AuditEntry) {
  return isNewActivity(entry) || isNewPayment(entry) || isEditorialCreation(entry) || isImageChange(entry) || isNewTranslation(entry) || reversibleFields(entry).length > 0;
}

async function undoImages(tx: Tx, entry: AuditEntry) {
  const [activity] = await tx.query("SELECT id FROM activities WHERE id = $1 FOR UPDATE", [entry.entity_id]);
  if (!activity) throw new ReviewError("La scheda è stata rimossa.");
  const current = await readActivityImages(tx, entry.entity_id);
  const versions = entry.changes?.images as { before: typeof current; after: typeof current };
  const [match] = await tx.query<{ same: boolean }>("SELECT $1::jsonb = $2::jsonb AS same", [JSON.stringify(current), JSON.stringify(versions.after)]);
  if (!match?.same) throw new ReviewError("Le immagini sono cambiate dopo questa modifica.");
  await replaceActivityImages(tx, entry.entity_id, versions.before);
  await tx.query("UPDATE activities SET updated_at = now() WHERE id = $1", [entry.entity_id]);
  await auditCollection(tx, "activity", entry.entity_id, "images", current, versions.before);
}

async function undoNewTranslation(tx: Tx, entry: AuditEntry & { source_table: keyof typeof translationTables }) {
  const table = entry.source_table;
  const category = table === "category_translations";
  const rows = await tx.query(
    `DELETE FROM ${table} AS target WHERE ${translationTables[table]} AND audit_safe_row(to_jsonb(target)) = $3::jsonb
      RETURNING id`,
    [category ? entry.subject_key : entry.entity_id, category ? entry.changes?.language_code : entry.subject_key, JSON.stringify(entry.changes)],
  );
  if (!rows.length) throw new ReviewError("La traduzione è stata rimossa o modificata dopo la creazione.");
}

async function restoreFields(tx: Tx, entry: AuditEntry, textOnly: boolean) {
  const fields = reversibleFields(entry, textOnly);
  if (!fields.length || !entry.source_table) throw new ReviewError("Non ci sono campi da ripristinare per questa modifica.");
  const table = entry.source_table;
  const { where } = restorationRules[table];
  const diff = entry.changes as Record<string, { before: unknown; after: unknown }>;
  const before = Object.fromEntries(fields.map((field) => [field, diff[field].before]));
  const after = Object.fromEntries(fields.map((field) => [field, diff[field].after]));
  if (table === "activities" && fields.some((field) => field === "kind" || field === "attributes")) {
    const [current] = await tx.query<{ kind: PlaceKind | null; attributes: PlaceAttributes }>(
      "SELECT kind, attributes FROM activities WHERE id = $1 FOR UPDATE", [entry.entity_id],
    );
    if (current) {
      const kind = Object.hasOwn(before, "kind") ? before.kind as PlaceKind | null : current.kind;
      const attributes = Object.hasOwn(before, "attributes") ? before.attributes as PlaceAttributes : current.attributes;
      // A restore may also return a previously generic activity to its original state.
      if (isCommercialPlace(kind, attributes)) {
        try {
          await requireActivityPayment(tx, entry.entity_id, { kind, attributes }, current);
        } catch (error) {
          if (error instanceof ActivityPaymentError) throw new ReviewError(error.message);
          throw error;
        }
      }
    }
  }
  // Compare each top-level value exactly, including nested attributes. PostgreSQL rechecks
  // the condition after waiting for a concurrent update of the same row.
  const compared = textOnly ? fields : [...new Set([...fields, ...coupledFields(table, fields)])];
  const rows = await tx.query(
    `UPDATE ${table} AS target SET ${fields.map((field) => `${field} = previous.${field}`).join(", ")}
       FROM jsonb_populate_record(NULL::${table}, $3::jsonb) AS previous
      WHERE ${where}
        AND ($4::boolean OR NOT EXISTS (
          SELECT 1 FROM jsonb_each($5::jsonb) AS expected(key, value)
           WHERE to_jsonb(target)->expected.key IS DISTINCT FROM expected.value
        ))
        AND ($4::boolean OR NOT EXISTS (
          SELECT 1 FROM admin_audit_log later
           WHERE later.entity = $6 AND later.entity_id = $1 AND later.source_table = $7
             AND later.id > $8::bigint AND later.changes ?| $9::text[]
             AND later.subject_key IS NOT DISTINCT FROM $2
        ))
      RETURNING target.id`,
    [entry.entity_id, entry.subject_key, JSON.stringify(before), textOnly, JSON.stringify(after),
      entry.entity, table, entry.id, compared],
  );
  if (!rows.length) throw new ReviewError("La scheda è stata rimossa o questi campi sono cambiati dopo la modifica.");
}

function coupledFields(table: string, fields: string[]) {
  const groups = table === "activities" ? [["kind", "attributes"], ["google_maps_url", "latitude", "longitude"]]
    : table === "taormina_events" ? [["starts_at", "ends_at"], ["latitude", "longitude"], ["title", "description", "translations"]]
    : table === "activity_offers" ? [["valid_from", "valid_to"], ["title", "description", "translations"]] : [];
  return groups
    .filter((group) => group.some((field) => fields.includes(field))).flat();
}

export async function restoreActivityText(actor: StaffSession, activityId: number, auditId: string) {
  return auditedTransaction(actor, async (tx) => {
    const [entry] = await tx.query<AuditEntry>(
      `SELECT l.* FROM admin_audit_log l WHERE l.id = $1 AND l.entity = 'activity' AND l.entity_id = $2`,
      [auditId, activityId],
    );
    if (!entry || !canRestoreActivityText(entry)) throw new ReviewError("Versione dei campi non disponibile.");
    await restoreFields(tx, entry, true);
  });
}

async function markReviewed(tx: Tx, ids: string[], adminId: number, decision: "approve" | "undo") {
  await tx.query(
    "UPDATE admin_audit_log SET reviewed_at = now(), reviewed_by = $2, review_decision = $3 WHERE id = ANY($1::bigint[])",
    [ids, adminId, decision],
  );
}

async function verifyPayment(tx: Tx, paymentId: number, adminId: number, activityId?: number) {
  const rows = await tx.query(
    `UPDATE activity_payments SET verified_at = now(), verified_by = $2
      WHERE id = $1 AND verification_required AND verified_at IS NULL
        AND ($3::int IS NULL OR activity_id = $3) RETURNING id`,
    [paymentId, adminId, activityId ?? null],
  );
  return rows.length > 0;
}

export async function verifyPendingPayment(actor: StaffSession, activityId: number, paymentId: number) {
  return auditedTransaction(actor, async (tx) => {
    const entries = await tx.query<{ id: string }>(
      `SELECT l.id::text FROM admin_audit_log l JOIN activity_payments p ON p.id = l.entity_id
        WHERE l.entity = 'payment' AND l.entity_id = $1 AND p.activity_id = $2 AND ${pending}
        ORDER BY l.id FOR UPDATE OF l`,
      [paymentId, activityId],
    );
    const verified = await verifyPayment(tx, paymentId, actor.userId, activityId);
    if (!verified) {
      const [existing] = await tx.query("SELECT id FROM verified_activity_payments WHERE activity_id = $1 AND id = $2", [activityId, paymentId]);
      if (!existing) throw new ReviewError("Pagamento non disponibile per questa attività.");
    }
    await markReviewed(tx, entries.map((entry) => entry.id), actor.userId, "approve");
    return verified;
  });
}

async function canPublishActivity(tx: Tx, id: number) {
  const [activity] = await tx.query<{ kind: PlaceKind | null; attributes: PlaceAttributes }>(
    "SELECT kind, attributes FROM activities WHERE id = $1 FOR UPDATE", [id],
  );
  return !activity || !isCommercialPlace(activity.kind, activity.attributes) || await hasVerifiedPayment(id, null, tx);
}

export async function reviewChanges(actor: StaffSession, ids: string[], decision: "approve" | "undo", bulk = false) {
  return auditedTransaction(actor, async (tx) => {
    const entries = await tx.query<AuditEntry>(
      `SELECT l.* FROM admin_audit_log l WHERE l.id = ANY($1::bigint[]) AND ${pending}
        ORDER BY l.id FOR UPDATE`,
      [ids],
    );
    const reviewed: string[] = [];
    for (const entry of entries) {
      if (bulk && entry.entity === "payment") continue;
      if (isPartnerOffer(entry)) {
        await tx.query(
          `UPDATE activity_offers SET review_status = $2, active = active AND $2 = 'approved', updated_at = now()
            WHERE id = $1 AND review_status = 'pending'`,
          [entry.entity_id, decision === "approve" ? "approved" : "rejected"],
        );
      } else if (decision === "approve") {
        if (isNewActivity(entry)) {
          if (!await canPublishActivity(tx, entry.entity_id)) {
            if (bulk) continue;
            throw new ReviewError("Verifica il pagamento prima di pubblicare l’attività commerciale.");
          }
          await tx.query("UPDATE activities SET published = true WHERE id = $1 AND NOT published", [entry.entity_id]);
        }
        if (isNewPayment(entry)) await verifyPayment(tx, entry.entity_id, actor.userId);
      } else if (isNewActivity(entry)) {
        await tx.query("UPDATE activities SET published = false WHERE id = $1 AND published", [entry.entity_id]);
      } else if (isNewPayment(entry)) {
        await tx.query("DELETE FROM activity_payments WHERE id = $1 AND verification_required AND verified_at IS NULL", [entry.entity_id]);
      } else if (isEditorialCreation(entry)) {
        await undoEditorialCreation(tx, entry);
      } else if (isImageChange(entry)) {
        await undoImages(tx, entry);
      } else if (isNewTranslation(entry)) {
        await undoNewTranslation(tx, entry);
      } else {
        await restoreFields(tx, entry, false);
      }
      reviewed.push(String(entry.id));
    }
    await markReviewed(tx, reviewed, actor.userId, decision);
    return reviewed.length;
  });
}


export async function listArchivedDrafts() {
  return query<{ id: number; name: string }>(
    `SELECT a.id, a.name FROM activities a
      WHERE NOT a.published AND EXISTS (
        SELECT 1 FROM admin_audit_log l WHERE l.entity = 'activity' AND l.entity_id = a.id
          AND l.source_table = 'activities' AND l.action = 'create' AND l.review_decision = 'undo'
      )
      ORDER BY a.name, a.id`,
  );
}

export async function publishArchivedDraft(actor: StaffSession, activityId: number) {
  return auditedTransaction(actor, async (tx) => {
    if (!await canPublishActivity(tx, activityId)) throw new ReviewError("Verifica il pagamento prima di pubblicare l’attività commerciale.");
    const rows = await tx.query(
      `UPDATE activities a SET published = true
        WHERE a.id = $1 AND NOT a.published AND EXISTS (
          SELECT 1 FROM admin_audit_log l WHERE l.entity = 'activity' AND l.entity_id = a.id
            AND l.source_table = 'activities' AND l.action = 'create' AND l.review_decision = 'undo'
        ) RETURNING id`,
      [activityId],
    );
    return rows.length > 0;
  });
}
