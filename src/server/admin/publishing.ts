import "server-only";
import { activityReadiness, mapsLinkHasCoordinates, missingRequired, type ReadinessItem } from "@/lib/activity-readiness";
import { isCommercialPlace, PlaceKindSchema, type PlaceAttributes } from "@/lib/place-kinds";
import { query, queryOne, type Tx } from "../db";
import type { StaffSession } from "../auth/guard";
import { auditedTransaction } from "./audit";
import { hasVerifiedPayment } from "./sponsorship";

export class PublishError extends Error {}

type Row = {
  id: number; updated_at: string | null;
  name: string; kind: string | null; category: string | null; address: string | null; phone_number: string | null;
  opening_hours: string | null; description: string | null; audio_guide_text: string | null; attributes: PlaceAttributes | null;
  google_maps_url: string | null; has_coordinates: boolean; published: boolean;
  images: { url: string; description: string | null; is_main: boolean }[]; translations: string[];
};

const READINESS_SELECT = `SELECT a.id::int, a.name, a.kind, a.category, a.address, a.phone_number, a.opening_hours, a.description, a.audio_guide_text,
            a.attributes, a.google_maps_url, a.published, a.updated_at::text,
            (a.latitude IS NOT NULL AND a.longitude IS NOT NULL) AS has_coordinates,
            COALESCE((SELECT jsonb_agg(jsonb_build_object('url', i.image_url, 'description', i.description, 'is_main', COALESCE(i.is_main, false)))
                        FROM activity_images i WHERE i.activity_id = a.id), '[]') AS images,
            ARRAY(SELECT t.language_code FROM activity_translations t WHERE t.activity_id = a.id) AS translations
       FROM activities a`;

function readinessOf(row: Row) {
  const kind = PlaceKindSchema.safeParse(row.kind).data ?? null;
  const attributes = row.attributes ?? {};
  const items = activityReadiness({
    ...row, kind, attributes, translations: row.translations,
    hasPosition: row.has_coordinates || mapsLinkHasCoordinates(row.google_maps_url),
  });
  return { items, published: row.published, commercial: isCommercialPlace(kind, attributes) };
}

/** The publishing checklist of a stored card, read inside the transaction (row locked). */
export async function storedReadiness(tx: Tx, id: number): Promise<{ items: ReadinessItem[]; published: boolean; commercial: boolean } | null> {
  const [row] = await tx.query<Row>(`${READINESS_SELECT} WHERE a.id = $1 FOR UPDATE OF a`, [id]);
  return row ? readinessOf(row) : null;
}

/** Drafts waiting for an operator, most recently changed first, with what each still lacks. */
export async function listDraftsToVerify(limit = 100) {
  const rows = await query<Row>(`${READINESS_SELECT} WHERE NOT a.published ORDER BY a.updated_at DESC NULLS LAST, a.id DESC LIMIT $1`, [limit]);
  return rows.map((row) => ({
    id: row.id, name: row.name, category: row.category, updated_at: row.updated_at,
    missing: missingRequired(readinessOf(row).items).map((item) => item.label),
  }));
}

/** Why a card cannot go live yet, or null when it can: missing required items, or an unverified payment. */
export async function publishBlocker(tx: Tx, id: number): Promise<string | null> {
  const state = await storedReadiness(tx, id);
  if (!state) return "Scheda non trovata.";
  const missing = missingRequired(state.items);
  if (missing.length) return `Prima di pubblicare completa: ${missing.map((item) => item.label.toLowerCase()).join(", ")}.`;
  if (state.commercial && !await hasVerifiedPayment(id, null, tx)) return "Verifica il pagamento prima di pubblicare l’attività commerciale.";
  return null;
}

/** Publishes a complete card or takes a card out of the guide. Audited. */
export async function setActivityPublished(actor: StaffSession, id: number, published: boolean): Promise<void> {
  await auditedTransaction(actor, async (tx) => {
    if (published) {
      const blocker = await publishBlocker(tx, id);
      if (blocker) throw new PublishError(blocker);
    }
    const rows = await tx.query("UPDATE activities SET published = $2, updated_at = now() WHERE id = $1 RETURNING id", [id, published]);
    if (!rows.length) throw new PublishError("Scheda non trovata.");
  });
}

/** Whether a card has map coordinates stored. */
export async function hasStoredPosition(id: number): Promise<boolean> {
  const row = await queryOne<{ ok: boolean }>("SELECT (latitude IS NOT NULL AND longitude IS NOT NULL) AS ok FROM activities WHERE id = $1", [id]);
  return row?.ok === true;
}
