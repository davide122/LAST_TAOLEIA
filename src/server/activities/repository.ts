import "server-only";
import { query } from "../db";
import type { Lang } from "@/lib/i18n";
import type { ActivityCard, MapPoint } from "@/lib/types";
import { latLngFromMapsUrl } from "./text";

/**
 * All reads of the `activities` table for the public site go through here.
 * Translations override the Italian base fields when present.
 */

type ActivityRow = {
  id: number;
  name: string;
  /** The original Italian name, which visitors often use whatever their language. */
  base_name: string;
  category: string | null;
  description: string | null;
  address: string | null;
  phone_number: string | null;
  website: string | null;
  google_maps_url: string | null;
  menu: string | null;
  prices: string | null;
  opening_hours: string | null;
  ticket_info: string | null;
  offers: string | null;
  specialties: string | null;
  proposals: string | null;
  audio_guide_text: string | null;
};

const SELECT_LOCALIZED = `
  SELECT
    a.id,
    COALESCE(NULLIF(t.name, ''), a.name)                         AS name,
    a.name                                                       AS base_name,
    a.category,
    COALESCE(NULLIF(t.description, ''), a.description)           AS description,
    a.address,
    a.phone_number,
    a.website,
    a.google_maps_url,
    COALESCE(NULLIF(t.menu, ''), a.menu)                         AS menu,
    COALESCE(NULLIF(t.prices, ''), a.prices)                     AS prices,
    a.opening_hours,
    a.ticket_info,
    a.offers,
    a.specialties,
    a.proposals,
    COALESCE(NULLIF(t.audio_guide_text, ''), a.audio_guide_text) AS audio_guide_text
  FROM activities a
  LEFT JOIN activity_translations t ON t.activity_id = a.id AND t.language_code = $1
`;

export type ActivityCandidate = ActivityRow;

export async function findByExactName(lang: Lang, name: string): Promise<ActivityRow[]> {
  return query<ActivityRow>(
    `${SELECT_LOCALIZED}
     WHERE lower(COALESCE(NULLIF(t.name, ''), a.name)) = lower($2) OR lower(a.name) = lower($2)`,
    [lang, name],
  );
}

/**
 * Activities in a category. In production `category` is a free-form list
 * ("Itinerari natura, Parco naturale - Spiaggia - Top 5"), so the category is
 * matched against each item of the list, by stem: "Spiagge" finds "Spiaggia",
 * "Musei" finds "Museo".
 */
export async function findByCategory(lang: Lang, category: string): Promise<ActivityRow[]> {
  const stem = categoryStem(category);
  if (!stem) return [];
  return query<ActivityRow>(
    `${SELECT_LOCALIZED}
     WHERE EXISTS (
       SELECT 1 FROM regexp_split_to_table(lower(COALESCE(a.category, '')), '\\s*[,;/|–-]\\s*') AS part
        WHERE part = lower($2) OR part LIKE $3
     )`,
    [lang, category.trim(), `${stem}%`],
  );
}

/** Drops the plural/singular ending so both forms match; never shorter than four letters. */
export function categoryStem(category: string): string {
  const c = category
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
  if (c.length < 4) return c;
  return c.slice(0, Math.max(4, c.length - 2)).replace(/[%_\\]/g, "");
}

export async function findByPatterns(lang: Lang, patterns: string[]): Promise<ActivityRow[]> {
  if (patterns.length === 0) return [];
  return query<ActivityRow>(
    `${SELECT_LOCALIZED}
     WHERE COALESCE(NULLIF(t.name, ''), a.name) ILIKE ANY($2)
        OR a.name ILIKE ANY($2)
        OR COALESCE(NULLIF(t.description, ''), a.description) ILIKE ANY($2)
        OR COALESCE(a.category, '')    ILIKE ANY($2)
        OR COALESCE(a.offers, '')      ILIKE ANY($2)
        OR COALESCE(a.specialties, '') ILIKE ANY($2)
        OR COALESCE(a.proposals, '')   ILIKE ANY($2)`,
    [lang, patterns],
  );
}

export async function toCard(row: ActivityRow, lang: Lang): Promise<ActivityCard> {
  const images = await query<{ image_url: string; description: string | null }>(
    `SELECT image_url, description
       FROM activity_images
      WHERE activity_id = $1
      ORDER BY is_main DESC NULLS LAST, id ASC
      LIMIT 12`,
    [row.id],
  );
  return {
    id: row.id,
    name: row.name.trim(),
    category: row.category,
    description: row.description,
    address: row.address,
    phone: row.phone_number,
    website: normalizeWebsite(row.website),
    mapsUrl: row.google_maps_url,
    menu: row.menu,
    prices: row.prices,
    openingHours: row.opening_hours,
    ticketInfo: row.ticket_info,
    offers: row.offers,
    specialties: row.specialties,
    audioGuideText: row.audio_guide_text,
    images: images.map((i) => ({ url: i.image_url, alt: i.description })),
    lang,
  };
}

function normalizeWebsite(url: string | null): string | null {
  if (!url?.trim()) return null;
  const u = url.trim();
  return /^https?:\/\//i.test(u) ? u : `https://${u}`;
}

export async function listMapPoints(lang: Lang): Promise<MapPoint[]> {
  const rows = await query<{
    id: number;
    name: string;
    category: string | null;
    address: string | null;
    google_maps_url: string | null;
    latitude: number | null;
    longitude: number | null;
  }>(
    `SELECT a.id, COALESCE(NULLIF(t.name, ''), a.name) AS name, a.category, a.address,
            a.google_maps_url, a.latitude, a.longitude
       FROM activities a
       LEFT JOIN activity_translations t ON t.activity_id = a.id AND t.language_code = $1
      WHERE a.latitude IS NOT NULL OR (a.google_maps_url IS NOT NULL AND a.google_maps_url <> '')
      ORDER BY name`,
    [lang],
  );
  return rows.flatMap((r) => {
    // Stored coordinates first (resolved from short links), then whatever the URL itself carries.
    const position: [number, number] | null =
      r.latitude !== null && r.longitude !== null ? [r.latitude, r.longitude] : latLngFromMapsUrl(r.google_maps_url);
    return position ? [{ id: r.id, name: r.name, category: r.category, address: r.address, position }] : [];
  });
}

export async function getActivityCardById(id: number, lang: Lang): Promise<ActivityCard | null> {
  const rows = await query<ActivityRow>(`${SELECT_LOCALIZED} WHERE a.id = $2`, [lang, id]);
  return rows[0] ? toCard(rows[0], lang) : null;
}

/** Category resolution: matches a query against categories, keywords and their translations. */
export async function findCategoryMatch(
  lang: Lang,
  normalizedQuery: string,
  tokens: string[],
): Promise<{ category: string; display: string; direct: boolean } | null> {
  type Hit = { category: string; display: string; direct: boolean };
  const hits = await query<Hit>(
    `WITH hits AS (
       SELECT category_name AS category, 100 AS score
         FROM category_translations
        WHERE language_code = $1 AND lower(translated_name) = $2
       UNION ALL
       SELECT DISTINCT category, 100 FROM activities WHERE lower(category) = $2
       UNION ALL
       SELECT category, 95 FROM keywords WHERE lower(keyword) = $2
       UNION ALL
       SELECT k.category, 95
         FROM keyword_translations kt JOIN keywords k ON k.id = kt.keyword_id
        WHERE kt.language_code = $1 AND lower(kt.keyword) = $2
       UNION ALL
       SELECT category, 80 FROM keywords WHERE lower(keyword) = ANY($3)
       UNION ALL
       SELECT k.category, 80
         FROM keyword_translations kt JOIN keywords k ON k.id = kt.keyword_id
        WHERE kt.language_code = $1 AND lower(kt.keyword) = ANY($3)
     )
     SELECT h.category, COALESCE(t.translated_name, h.category) AS display, h.score >= 95 AS direct
       FROM hits h
       LEFT JOIN category_translations t ON t.category_name = h.category AND t.language_code = $1
      WHERE h.category IS NOT NULL AND h.category <> ''
      ORDER BY h.score DESC, h.category
      LIMIT 1`,
    [lang, normalizedQuery, tokens],
  );
  return hits[0] ?? null;
}
