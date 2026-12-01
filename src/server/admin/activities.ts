import "server-only";
import { auditedTransaction } from "./audit";
import type { AdminSession } from "../auth/session";
import { z } from "zod";
import { LANGUAGES, type Lang } from "@/lib/i18n";
import { query, queryOne } from "../db";
import { translateFields } from "../ai/translate";
import { resolveCoordinates } from "../activities/geo";
import { dateInRome } from "../sponsorship/dates";
import { EXPIRY_WINDOW_DAYS, SPONSORSHIP_DATES_SQL, type SponsorshipDates, type SponsorshipFilter } from "./sponsorship";

export type ActivityListItem = SponsorshipDates & {
  id: number;
  name: string;
  category: string | null;
  address: string | null;
  updated_at: string | null;
  image: string | null;
  has_coordinates: boolean;
  translations: string[];
};

export async function listActivities(opts: { q?: string; category?: string; sponsorship?: SponsorshipFilter }): Promise<ActivityListItem[]> {
  const params: unknown[] = [dateInRome()];
  const where: string[] = [];
  if (opts.q?.trim()) {
    params.push(`%${opts.q.trim()}%`);
    where.push(`(a.name ILIKE $${params.length} OR a.address ILIKE $${params.length})`);
  }
  if (opts.category?.trim()) {
    params.push(opts.category.trim());
    where.push(`a.category = $${params.length}`);
  }
  if (opts.sponsorship === "active") where.push("s.active_until IS NOT NULL");
  if (opts.sponsorship === "expiring") {
    params.push(EXPIRY_WINDOW_DAYS);
    where.push(`s.active_until <= $1::date + $${params.length}::int`);
  }
  if (opts.sponsorship === "expired") where.push("s.active_until IS NULL AND s.expired_on IS NOT NULL");
  return query<ActivityListItem>(
    `WITH sponsorship AS (${SPONSORSHIP_DATES_SQL})
     SELECT a.id, a.name, a.category, a.address, a.updated_at::text, s.active_until::text, s.expired_on::text,
            (SELECT image_url FROM activity_images i WHERE i.activity_id = a.id ORDER BY is_main DESC NULLS LAST, id LIMIT 1) AS image,
            (a.latitude IS NOT NULL) AS has_coordinates,
            COALESCE((SELECT array_agg(t.language_code ORDER BY t.language_code) FROM activity_translations t WHERE t.activity_id = a.id), '{}') AS translations
       FROM activities a
       LEFT JOIN sponsorship s ON s.activity_id = a.id
      ${where.length ? `WHERE ${where.join(" AND ")}` : ""}
      ORDER BY a.name`,
    params,
  );
}

export async function listCategories(): Promise<string[]> {
  const rows = await query<{ category: string }>(
    `SELECT DISTINCT category FROM activities WHERE category IS NOT NULL AND category <> ''
     UNION SELECT DISTINCT category FROM keywords WHERE category IS NOT NULL AND category <> ''
     ORDER BY 1`,
  );
  return rows.map((r) => r.category);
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
  name: z.string().trim().min(2, "Il nome è obbligatorio").max(255),
  category: optionalText,
  email: z
    .union([z.literal(""), z.email("Email non valida")])
    .optional()
    .transform((v) => v || null),
  address: optionalText,
  phone_number: optionalText.refine((v) => !v || v.length <= 50, "Telefono troppo lungo"),
  website: optionalText,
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
        url: z.url("URL immagine non valido").max(2000),
        description: optionalText,
        is_main: z.boolean(),
      }),
    )
    .max(30),
});
export type ActivityInput = z.infer<typeof ActivityInput>;

const COLUMNS = [
  "name", "category", "email", "address", "phone_number", "website", "google_maps_url", "description",
  "audio_guide_text", "menu", "prices", "opening_hours", "ticket_info", "offers", "specialties", "proposals",
] as const;

export type ActivityRecord = { id: number } & Omit<ActivityInput, "images"> & {
  images: { url: string; description: string | null; is_main: boolean }[];
};

export async function getActivity(id: number): Promise<ActivityRecord | null> {
  const row = await queryOne<ActivityRecord>(`SELECT id, ${COLUMNS.join(", ")} FROM activities WHERE id = $1`, [id]);
  if (!row) return null;
  row.email ||= null;
  row.images = await query(
    `SELECT image_url AS url, description, COALESCE(is_main, false) AS is_main
       FROM activity_images WHERE activity_id = $1 ORDER BY is_main DESC NULLS LAST, id`,
    [id],
  );
  return row;
}

export async function saveActivity(id: number | null, input: ActivityInput, actor?: AdminSession): Promise<number> {
  // Exactly one main image when there are images.
  const images = input.images.map((img, i) => ({ ...img, is_main: false, _i: i }));
  const main = input.images.findIndex((i) => i.is_main);
  if (images.length) images[main >= 0 ? main : 0]!.is_main = true;

  // Resolved before the transaction: it may make a network call to Google.
  const coords = await resolveCoordinates(input.google_maps_url);
  const allColumns = [...COLUMNS, "latitude", "longitude"];

  return auditedTransaction(actor, async (tx) => {
    // `email` is NOT NULL in the production schema: store "" rather than NULL.
    const values = [
      ...COLUMNS.map((c) => (c === "email" ? (input.email ?? "") : input[c])),
      coords?.[0] ?? null,
      coords?.[1] ?? null,
    ];
    let activityId: number;
    if (id === null) {
      const rows = await tx.query<{ id: number }>(
        `INSERT INTO activities (${allColumns.join(", ")}) VALUES (${allColumns.map((_, i) => `$${i + 1}`).join(", ")}) RETURNING id`,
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
      await tx.query(`DELETE FROM activity_images WHERE activity_id = $1`, [id]);
    }
    for (const img of images) {
      await tx.query(
        `INSERT INTO activity_images (activity_id, image_url, description, is_main) VALUES ($1, $2, $3, $4)`,
        [activityId, img.url, img.description, img.is_main],
      );
    }
    return activityId;
  });
}

/** Finds map positions for activities that have a Maps link but no stored coordinates yet. */
export async function backfillCoordinates(actor?: AdminSession, ids?: number[]): Promise<{ updated: number; failed: string[] }> {
  const rows = await query<{ id: number; name: string; google_maps_url: string }>(
    `SELECT id, name, google_maps_url FROM activities
      WHERE (latitude IS NULL OR longitude IS NULL) AND google_maps_url IS NOT NULL AND google_maps_url <> ''
        AND ($1::int[] IS NULL OR id = ANY($1))` ,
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
  // activity_images and activity_translations cascade.
  await auditedTransaction(actor, (tx) => tx.query(`DELETE FROM activities WHERE id = $1`, [id]));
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
