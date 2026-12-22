import "server-only";
import { verifyActivityUploads } from "../activities/cloudinary";
import { auditCollection, auditedTransaction } from "./audit";
import type { AdminSession } from "../auth/session";
import { z } from "zod";
import { attributeSchema, isCommercialPlace, PLACE_KINDS, PlaceKindSchema, usesStandardField, type PlaceAttributes } from "@/lib/place-kinds";
import { LANGUAGES, type Lang } from "@/lib/i18n";
import { query, queryOne, type Tx } from "../db";
import { translateFields } from "../ai/translate";
import { resolveCoordinates } from "../activities/geo";
import { listCategories as guideCategories } from "../activities/categories";
import { dateInRome } from "../sponsorship/dates";
import { EXPIRY_WINDOW_DAYS, SPONSORSHIP_DATES_SQL, hasVerifiedPayment, insertActivityPayment, type PaymentInput, type SponsorshipDates, SponsorshipFilter } from "./sponsorship";

export type ActivityListItem = SponsorshipDates & {
  id: number;
  name: string;
  category: string | null;
  address: string | null;
  updated_at: string | null;
  image: string | null;
  has_coordinates: boolean;
  has_description: boolean;
  has_audio: boolean;
  translations: string[];
  published: boolean;
  reservable: boolean;
  can_resolve_position: boolean;
  has_kind: boolean;
  has_hours: boolean;
  completeness: number;
};

const PAGE_SIZE = 50;
const SORTS = {
  name: "a.name, a.id",
  category: "a.category NULLS LAST, a.name, a.id",
  updated: "a.updated_at DESC NULLS LAST, a.id",
  sponsorship: "s.active_until ASC NULLS LAST, s.expired_on DESC NULLS LAST, a.name, a.id",
} as const;

export const ActivityListFilters = z.object({
  q: z.string().trim().max(200).catch(""),
  category: z.string().trim().max(100).catch(""),
  sponsorship: SponsorshipFilter.optional().catch(undefined),
  sort: z.enum(["name", "category", "updated", "sponsorship"]).catch("name"),
  completeness: z.literal("incomplete").optional().catch(undefined),
  classification: z.literal("unclassified").optional().catch(undefined),
  publication: z.enum(["draft", "published"]).optional().catch(undefined),
  page: z.coerce.number().int().min(1).max(100_000).catch(1),
});
type ListOptions = z.infer<typeof ActivityListFilters>;

export async function listActivities(opts: Partial<ListOptions>, showSponsorship = true) {
  const page = opts.page ?? 1;
  const sort = !showSponsorship && opts.sort === "sponsorship" ? "name" : opts.sort ?? "name";
  const sponsorship = showSponsorship ? opts.sponsorship : undefined;
  const translationLanguages = LANGUAGES.filter((lang) => lang !== "it");
  const withoutHours = Object.keys(PLACE_KINDS).filter((kind) => !usesStandardField(PlaceKindSchema.parse(kind), "opening_hours"));
  const result = await queryOne<{ items: ActivityListItem[]; total: number }>(
    `WITH ${showSponsorship ? `sponsorship AS (${SPONSORSHIP_DATES_SQL}),` : ""}
     eligible AS (
       SELECT a.id, row_number() OVER (ORDER BY ${SORTS[sort]}) AS position,
              ${showSponsorship ? "s.active_until::text, s.expired_on::text" : "NULL::text AS active_until, NULL::text AS expired_on"}
         FROM activities a
         ${showSponsorship ? "LEFT JOIN sponsorship s ON s.activity_id = a.id" : "CROSS JOIN (SELECT $1::date) AS calendar"}
        WHERE ($2 = '' OR a.name ILIKE $2 OR a.address ILIKE $2)
          AND ($3 = '' OR a.category = $3)
          AND ($11::text IS NULL OR a.published = ($11 = 'published'))
          AND (NOT $12::boolean OR a.kind IS NULL)
          ${showSponsorship ? `AND ($4::text IS NULL
            OR ($4 = 'active' AND s.active_until IS NOT NULL)
            OR ($4 = 'expiring' AND s.active_until <= $1::date + $7::int)
            OR ($4 = 'expired' AND s.active_until IS NULL AND s.expired_on IS NOT NULL))`
            : "AND $4::text IS NULL AND $7::int > 0"}
     ), candidates AS (
       SELECT * FROM eligible ORDER BY position
        LIMIT CASE WHEN $8::boolean THEN NULL ELSE $5::int END
        OFFSET CASE WHEN $8::boolean THEN 0 ELSE $6::int END
     ), checks AS (
       SELECT a.id, a.name, a.category, a.address, a.updated_at::text, a.published,
              a.attributes @> '{"reservable":true}'::jsonb AS reservable, e.active_until, e.expired_on, e.position,
              (SELECT COALESCE(NULLIF(thumbnail_url, ''), image_url) FROM activity_images i
                WHERE i.activity_id = a.id AND NULLIF(btrim(image_url), '') IS NOT NULL
                ORDER BY is_main DESC NULLS LAST, id LIMIT 1) AS image,
              (a.latitude BETWEEN -90 AND 90 AND a.longitude BETWEEN -180 AND 180) IS TRUE AS has_coordinates,
              NULLIF(btrim(a.google_maps_url), '') IS NOT NULL AS can_resolve_position,
              NULLIF(btrim(a.description), '') IS NOT NULL AS has_description,
              NULLIF(btrim(a.audio_guide_text), '') IS NOT NULL AS has_audio,
              NULLIF(btrim(a.kind), '') IS NOT NULL AS has_kind,
              (NULLIF(btrim(a.opening_hours), '') IS NOT NULL OR COALESCE(a.kind = ANY($10::text[]), false)) AS has_hours,
              ARRAY(SELECT t.language_code FROM activity_translations t
                     WHERE t.activity_id = a.id AND t.language_code = ANY($9::text[])
                       AND NULLIF(btrim(t.name), '') IS NOT NULL AND NULLIF(btrim(t.description), '') IS NOT NULL
                       AND (NULLIF(btrim(a.audio_guide_text), '') IS NULL OR NULLIF(btrim(t.audio_guide_text), '') IS NOT NULL)
                     ORDER BY t.language_code) AS translations
         FROM candidates e JOIN activities a ON a.id = e.id
     ), scored AS (
       SELECT checks.*, ((image IS NOT NULL)::int + has_coordinates::int + (has_description OR has_audio)::int +
              has_kind::int + has_hours::int + (cardinality(translations) = cardinality($9::text[]))::int) AS completeness
         FROM checks
     ), filtered AS (
       SELECT * FROM scored WHERE NOT $8::boolean OR completeness < 6
     ), items AS (
       SELECT * FROM filtered ORDER BY position LIMIT $5 OFFSET CASE WHEN $8::boolean THEN $6::int ELSE 0 END
     )
     SELECT COALESCE((SELECT jsonb_agg(to_jsonb(items) - 'position' ORDER BY position) FROM items), '[]') AS items,
            CASE WHEN $8::boolean THEN (SELECT count(*)::int FROM filtered)
                 ELSE (SELECT count(*)::int FROM eligible) END AS total`,
    [dateInRome(), opts.q ? `%${opts.q}%` : "", opts.category ?? "", sponsorship ?? null, PAGE_SIZE,
      (page - 1) * PAGE_SIZE, EXPIRY_WINDOW_DAYS, opts.completeness === "incomplete", translationLanguages, withoutHours, opts.publication ?? null, opts.classification === "unclassified"],
  );
  return { items: result?.items ?? [], total: result?.total ?? 0, pageSize: PAGE_SIZE };
}

/** How many cards are live and how many are drafts waiting for an operator. */
export async function countActivityStatus() {
  const row = await queryOne<{ drafts: number; published: number }>(
    "SELECT count(*) FILTER (WHERE NOT published)::int AS drafts, count(*) FILTER (WHERE published)::int AS published FROM activities",
  );
  return row ?? { drafts: 0, published: 0 };
}

export function listActivityChoices() {
  return query<{ id: number; name: string }>("SELECT id, name FROM activities ORDER BY name, id");
}

export async function searchAdminActivities(term: string) {
  return query<{ id: number; name: string; category: string | null }>(
    `SELECT id, name, category FROM activities WHERE name ILIKE $1
      ORDER BY (lower(name) = lower($2)) DESC, name, id LIMIT 12`,
    [`%${term}%`, term],
  );
}

export async function changeActivityCategory(ids: number[], category: string, actor: AdminSession) {
  const rows = await auditedTransaction(actor, (tx) => tx.query(
    `UPDATE activities SET category = $2, updated_at = now()
      WHERE id = ANY($1::int[]) AND category IS DISTINCT FROM $2 RETURNING id`,
    [ids, category],
  ));
  return rows.length;
}

export class ActivityPaymentError extends Error {}

type Classification = Pick<ActivityInput, "kind" | "attributes">;

export async function requireActivityPayment(
  tx: Tx, id: number | null, next: Classification, previous: Classification | null, payment?: PaymentInput,
) {
  if ((!previous || previous.kind) && !next.kind) throw new ActivityPaymentError("Scegli un tipo di luogo.");
  const enteringCommerce = isCommercialPlace(next.kind, next.attributes)
    && (!previous || !isCommercialPlace(previous.kind, previous.attributes));
  if (previous && payment && !enteringCommerce) {
    throw new ActivityPaymentError("Registra un pagamento in questo modulo quando passi a un tipo commerciale.");
  }
  if (!enteringCommerce) return;
  if (payment && Number.isInteger(payment.amount) && payment.amount > 0 && payment.plan?.trim()) return;
  if (id !== null && await hasVerifiedPayment(id, dateInRome(), tx)) return;
  throw new ActivityPaymentError("Per un’attività commerciale registra un pagamento con importo, data, periodo e piano.");
}

export async function duplicateActivity(id: number, actor: AdminSession, payment?: PaymentInput) {
  const columns = [...COLUMNS.filter((c) => c !== "name"), "latitude", "longitude"];
  return auditedTransaction(actor, async (tx) => {
    const [original] = await tx.query<Classification>("SELECT kind, attributes FROM activities WHERE id = $1 FOR SHARE", [id]);
    if (!original) throw new ActivityPaymentError("Attività non trovata.");
    await requireActivityPayment(tx, null, { ...original, kind: PlaceKindSchema.safeParse(original.kind).data ?? null }, null, payment);
    // Every new card, copies included, starts as a draft: an operator checks it and publishes it.
    const [copy] = await tx.query<{ id: number }>(
      `INSERT INTO activities (name, ${columns.join(", ")}, published)
       SELECT left(name, 247) || ' (copia)', ${columns.join(", ")},
              false
         FROM activities WHERE id = $1 FOR SHARE
       RETURNING id`,
      [id],
    );
    if (!copy) throw new ActivityPaymentError("Attività non trovata.");
    if (payment) await insertActivityPayment(tx, copy.id, actor.userId, payment);
    await tx.query(
      `INSERT INTO activity_images (activity_id, image_url, thumbnail_url, description, is_main, cloudinary_public_id)
       SELECT $2, image_url, thumbnail_url, description, is_main, cloudinary_public_id FROM activity_images WHERE activity_id = $1 ORDER BY id`,
      [id, copy.id],
    );
    await tx.query(
      `INSERT INTO activity_translations (activity_id, language_code, ${TRANSLATED_FIELDS.join(", ")})
       SELECT $2, language_code, left(NULLIF(name, ''), 247) || ' (copia)', description, menu, prices, audio_guide_text
         FROM activity_translations WHERE activity_id = $1`,
      [id, copy.id],
    );
    await auditCollection(tx, "activity", copy.id, "images", [], await readActivityImages(tx, copy.id));
    return copy.id;
  });
}

export function listCategories() {
  return guideCategories(true);
}

/* ---------- create / update ---------- */

const optionalText = z
  .string()
  .trim()
  .max(20_000)
  .transform((v) => (v === "" ? null : v))
  .nullable()
  .optional()
  .transform((v) => v ?? null);

export const ActivityInput = z.object({
  kind: PlaceKindSchema.nullish().transform((kind) => kind ?? null),
  attributes: z.record(z.string(), z.unknown()).default({}),
  name: z.string().trim().min(2, "Il nome è obbligatorio").max(255),
  category: optionalText.refine((v) => !v || v.length <= 100, "Categoria troppo lunga"),
  email: z
    .union([z.literal(""), z.email("Email non valida")])
    .nullish()
    .transform((v) => v || null),
  address: optionalText,
  phone_number: optionalText.refine((v) => !v || v.length <= 50, "Telefono troppo lungo"),
  website: optionalText.refine((v) => !v || v.length <= 255, "Indirizzo web troppo lungo"),
  google_maps_url: optionalText,
  description: optionalText,
  audio_guide_text: optionalText,
  menu: optionalText,
  prices: optionalText,
  opening_hours: optionalText,
  ticket_info: optionalText,
  offers: optionalText,
  specialties: optionalText,
  proposals: optionalText,
  images: z
    .array(
      z.object({
        url: z.url({ protocol: /^https?$/, error: "URL immagine non valido" }).max(2000),
        cloudinary_public_id: z.string().max(255).nullish().transform((value) => value ?? null),
        thumbnail_url: z.union([z.literal(""), z.url({ protocol: /^https?$/ }).max(2000)]).nullish().transform((value) => value || null),
        description: z.string("Inserisci il testo alternativo").trim().min(1, "Inserisci il testo alternativo").max(500),
        is_main: z.boolean(),
      }),
    )
    .max(30),
}).transform((input, ctx) => {
  const attributes = attributeSchema(input.kind).safeParse(input.attributes);
  if (!attributes.success) {
    for (const issue of attributes.error.issues) ctx.issues.push({ code: "custom", path: ["attributes", ...issue.path], message: issue.code === "custom" ? issue.message : "Controlla il valore inserito.", input: input.attributes });
    return z.NEVER;
  }
  return { ...input, attributes: attributes.data as PlaceAttributes };
});
export type ActivityInput = z.infer<typeof ActivityInput>;

const COLUMNS = [
  "name", "category", "email", "address", "phone_number", "website", "google_maps_url", "description",
  "audio_guide_text", "menu", "prices", "opening_hours", "ticket_info", "offers", "specialties", "proposals", "kind", "attributes",
] as const;

export type ActivityRecord = { id: number; published: boolean; updated_at: string | null } & Omit<ActivityInput, "images"> & {
  images: (Omit<ActivityInput["images"][number], "description"> & { description: string | null })[];
};

export async function getActivity(id: number): Promise<ActivityRecord | null> {
  const row = await queryOne<ActivityRecord>(
    `SELECT a.id, a.published, a.updated_at::text, ${COLUMNS.map((c) => `a.${c}`).join(", ")},
            COALESCE((SELECT jsonb_agg(jsonb_build_object('url', i.image_url, 'thumbnail_url', i.thumbnail_url, 'description', i.description,
                            'cloudinary_public_id', i.cloudinary_public_id, 'is_main', COALESCE(i.is_main, false)) ORDER BY i.id)
                        FROM activity_images i WHERE i.activity_id = a.id), '[]') AS images
       FROM activities a WHERE a.id = $1`,
    [id],
  );
  if (row) {
    row.email ||= null;
    row.kind = PlaceKindSchema.safeParse(row.kind).data ?? null;
  }
  return row;
}

type StoredImage = {
  image_url: string;
  thumbnail_url: string | null;
  description: string | null;
  is_main: boolean;
  cloudinary_public_id: string | null;
};

export function readActivityImages(tx: Tx, id: number) {
  return tx.query<StoredImage>(
    `SELECT image_url, thumbnail_url, description, COALESCE(is_main, false) AS is_main, cloudinary_public_id
       FROM activity_images WHERE activity_id = $1 ORDER BY id`,
    [id],
  );
}

export async function replaceActivityImages(tx: Tx, id: number, images: StoredImage[]) {
  await tx.query("DELETE FROM activity_images WHERE activity_id = $1", [id]);
  if (!images.length) return;
  await tx.query(
    `INSERT INTO activity_images (activity_id, image_url, thumbnail_url, description, is_main, cloudinary_public_id)
     SELECT $1, url, thumbnail_url, description, is_main, public_id
       FROM unnest($2::text[], $3::text[], $4::text[], $5::boolean[], $6::text[]) WITH ORDINALITY AS image(url, thumbnail_url, description, is_main, public_id, position)
      ORDER BY position`,
    [id, images.map((i) => i.image_url), images.map((i) => i.thumbnail_url), images.map((i) => i.description),
      images.map((i) => i.is_main), images.map((i) => i.cloudinary_public_id)],
  );
}

export async function saveActivity(id: number | null, input: ActivityInput, actor?: AdminSession, payment?: PaymentInput): Promise<number> {
  if (payment && !actor) throw new ActivityPaymentError("Accesso richiesto per registrare il pagamento.");

  const uploads = input.images.flatMap(({ cloudinary_public_id, url }) => cloudinary_public_id ? [{ cloudinary_public_id, url }] : []);
  if (uploads.length) {
    if (id === null) throw new Error("invalid_upload");
    const existing = await query<{ image_url: string; cloudinary_public_id: string }>(
      "SELECT image_url, cloudinary_public_id FROM activity_images WHERE activity_id = $1 AND cloudinary_public_id IS NOT NULL", [id],
    );
    const known = new Map(existing.map((row) => [row.cloudinary_public_id, row.image_url]));
    const added = uploads.filter((image) => known.get(image.cloudinary_public_id) !== image.url);
    if (!await verifyActivityUploads(id, added)) throw new Error("invalid_upload");
  }

  // Exactly one main image when there are images.
  const images = input.images.map((img) => ({ ...img, is_main: false }));
  const main = input.images.findIndex((i) => i.is_main);
  if (images.length) images[main >= 0 ? main : 0]!.is_main = true;

  // Resolve only changed or incomplete locations, outside the write transaction.
  const stored = id !== null && input.google_maps_url ? await queryOne<{ latitude: number; longitude: number }>(
    `SELECT latitude, longitude FROM activities
      WHERE id = $1 AND google_maps_url = $2 AND latitude IS NOT NULL AND longitude IS NOT NULL`,
    [id, input.google_maps_url],
  ) : null;
  const coords = stored ? [stored.latitude, stored.longitude] : await resolveCoordinates(input.google_maps_url);
  const allColumns = [...COLUMNS, "latitude", "longitude"];

  return auditedTransaction(actor, async (tx) => {
    // `email` is NOT NULL in the production schema: store "" rather than NULL.
    const values = [
      ...COLUMNS.map((c) => (c === "email" ? (input.email ?? "") : input[c])),
      coords?.[0] ?? null,
      coords?.[1] ?? null,
    ];
    let activityId: number;
    let previousImages: Awaited<ReturnType<typeof readActivityImages>> = [];
    const [previous] = id === null ? [] : await tx.query<Classification>(
      "SELECT kind, attributes FROM activities WHERE id = $1 FOR UPDATE", [id],
    );
    if (id !== null && !previous) throw new Error("not_found");
    await requireActivityPayment(tx, id, input, previous ?? null, payment);
    if (id === null) {
      // New cards always start as drafts, whoever creates them.
      const rows = await tx.query<{ id: number }>(
        `INSERT INTO activities (${allColumns.join(", ")}, published)
         VALUES (${allColumns.map((_, i) => `$${i + 1}`).join(", ")},
                 false) RETURNING id`,
        values,
      );
      activityId = rows[0]!.id;
    } else {
      const rows = await tx.query<{ id: number }>(
        `UPDATE activities SET ${allColumns.map((c, i) => `${c} = $${i + 1}`).join(", ")}, updated_at = now()
          WHERE id = $${allColumns.length + 1} RETURNING id`,
        [...values, id],
      );
      if (!rows[0]) throw new Error("not_found");
      activityId = id;
      if (actor) previousImages = await readActivityImages(tx, id);
    }
    const nextImages = images.map(({ url, ...image }) => ({ ...image, image_url: url }));
    await replaceActivityImages(tx, activityId, nextImages);
    if (actor) {
      await auditCollection(tx, "activity", activityId, "images", previousImages, nextImages);
      if (payment) await insertActivityPayment(tx, activityId, actor.userId, payment);
    }
    return activityId;
  });
}

/** Finds map positions for activities that have a Maps link but no stored coordinates yet. */
export async function backfillCoordinates(actor?: AdminSession, ids?: number[]): Promise<{ updated: number; failed: string[] }> {
  const rows = await query<{ id: number; name: string; google_maps_url: string }>(
    `SELECT id, name, google_maps_url FROM activities
      WHERE (latitude IS NULL OR longitude IS NULL) AND google_maps_url IS NOT NULL AND google_maps_url <> ''
        AND ($1::int[] IS NULL OR id = ANY($1))`,
    [ids ?? null],
  );
  let updated = 0;
  const failed: string[] = [];
  for (const r of rows) {
    const coords = await resolveCoordinates(r.google_maps_url);
    if (!coords) {
      failed.push(r.name);
      continue;
    }
    const rows = await auditedTransaction(actor, (tx) => tx.query(
      `UPDATE activities SET latitude = $2, longitude = $3, updated_at = now()
        WHERE id = $1 AND google_maps_url = $4 AND (latitude IS NULL OR longitude IS NULL) RETURNING id`,
      [r.id, coords[0], coords[1], r.google_maps_url],
    ));
    updated += rows.length;
  }
  return { updated, failed };
}

export async function deleteActivity(id: number, actor?: AdminSession): Promise<void> {
  await auditedTransaction(actor, async (tx) => {
    if (actor) await tx.query(
      `UPDATE admin_audit_log l SET reviewed_at = now(), reviewed_by = $2, review_decision = 'undo'
         FROM activity_payments p
        WHERE l.entity = 'payment' AND l.entity_id = p.id AND p.activity_id = $1
          AND l.actor_role = 'editor' AND l.reviewed_at IS NULL`,
      [id, actor.userId],
    );
    await tx.query("DELETE FROM activities WHERE id = $1", [id]);
  });
}

/* ---------- translations ---------- */

export const TRANSLATED_FIELDS = ["name", "description", "menu", "prices", "audio_guide_text"] as const;
export type TranslatedField = (typeof TRANSLATED_FIELDS)[number];
export type Translation = Record<TranslatedField, string | null> & { language_code: Lang; updated_at: string | null };

export async function getTranslations(activityId: number): Promise<Partial<Record<Lang, Translation>>> {
  const rows = await query<Translation>(
    `SELECT language_code, ${TRANSLATED_FIELDS.join(", ")}, updated_at::text FROM activity_translations WHERE activity_id = $1`,
    [activityId],
  );
  return Object.fromEntries(rows.map((r) => [r.language_code, r]));
}

export async function saveTranslation(
  activityId: number,
  lang: Lang,
  fields: Record<TranslatedField, string | null>,
  actor?: AdminSession,
): Promise<void> {
  const values = TRANSLATED_FIELDS.map((f) => fields[f]?.trim() || null);
  await auditedTransaction(actor, (tx) => tx.query(
    `INSERT INTO activity_translations (activity_id, language_code, ${TRANSLATED_FIELDS.join(", ")})
     VALUES ($1, $2, ${TRANSLATED_FIELDS.map((_, i) => `$${i + 3}`).join(", ")})
     ON CONFLICT (activity_id, language_code) DO UPDATE SET
       ${TRANSLATED_FIELDS.map((f) => `${f} = EXCLUDED.${f}`).join(", ")}, updated_at = now()`,
    [activityId, lang, ...values],
  ));
}

/** Machine-translates the Italian fields into every other language and stores them. */
export async function autoTranslateActivity(activityId: number, langs: Lang[] = LANGUAGES.filter((l) => l !== "it"), actor?: AdminSession) {
  const source = await queryOne<Record<TranslatedField, string | null>>(
    `SELECT ${TRANSLATED_FIELDS.join(", ")} FROM activities WHERE id = $1`,
    [activityId],
  );
  if (!source) throw new Error("not_found");
  for (const lang of langs) {
    const translated = await translateFields(source, lang, "a venue or attraction card in a Taormina tourist guide");
    await saveTranslation(activityId, lang, translated, actor);
  }
}
