import "server-only";
import { availabilityOn } from "../availability/repository";
import { activeOffersFor } from "../offers/public";
import { placeFacts, PlaceKindSchema, usesStandardField, type PlaceKind } from "@/lib/place-kinds";
import { imageUrl } from "@/lib/image-url";
import { publicSlug } from "@/lib/public-links";
import { query } from "../db";
import type { Lang } from "@/lib/i18n";
import type { ActivityCard, MapPoint, MapRoute } from "@/lib/types";
import { dateInRome } from "../sponsorship/dates";
import { PARTNER_LABEL_SQL, partnerDisclosureKey } from "../settings";
import { loadPublishedItineraries } from "../itineraries/public";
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
  kind?: PlaceKind | null;
  attributes?: unknown;
  reservable: boolean;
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
    a.category, a.kind, a.attributes,
    a.attributes @> '{"reservable":true}'::jsonb AS reservable,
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
     WHERE a.published AND (lower(COALESCE(NULLIF(t.name, ''), a.name)) = lower($2) OR lower(a.name) = lower($2))`,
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
     WHERE a.published AND EXISTS (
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
     WHERE a.published AND (COALESCE(NULLIF(t.name, ''), a.name) ILIKE ANY($2)
        OR a.name ILIKE ANY($2)
        OR COALESCE(NULLIF(t.description, ''), a.description) ILIKE ANY($2)
        OR COALESCE(NULLIF(t.audio_guide_text, ''), a.audio_guide_text) ILIKE ANY($2)
        OR COALESCE(a.category, '')    ILIKE ANY($2)
        OR COALESCE(a.offers, '')      ILIKE ANY($2)
        OR COALESCE(a.specialties, '') ILIKE ANY($2)
        OR COALESCE(a.proposals, '')   ILIKE ANY($2))`,
    [lang, patterns],
  );
}

export async function toCard(row: ActivityRow, lang: Lang, includePracticalDetails = false): Promise<ActivityCard | null> {
  const today = dateInRome();
  const [details] = await query<{ images: ActivityCard["images"]; partner: boolean }>(
    `SELECT COALESCE((
       SELECT jsonb_agg(jsonb_build_object('url', i.image_url, 'alt', i.description) ORDER BY i.is_main DESC NULLS LAST, i.id)
         FROM (SELECT id, image_url, description, is_main FROM activity_images WHERE activity_id = $1
                ORDER BY is_main DESC NULLS LAST, id LIMIT 12) i
     ), '[]') AS images, (${PARTNER_LABEL_SQL}) AS partner
       FROM activities a WHERE a.id = $1 AND a.published`,
    [row.id, today, partnerDisclosureKey],
  );
  if (!details) return null;
  const kind = PlaceKindSchema.safeParse(row.kind).data ?? null;
  const [exclusiveOffers, availability] = await Promise.all([
    activeOffersFor(row.id, lang), availabilityOn([row.id], today),
  ]);
  return {
    id: row.id,
    slug: publicSlug(row.id, row.base_name),
    name: row.name.trim(),
    category: row.category,
    kind,
    reservable: row.reservable === true,
    availability: availability.get(row.id) ?? { status: "open" },
    facts: placeFacts(kind, row.attributes ?? {}, lang),
    description: row.description,
    address: row.address,
    phone: row.phone_number,
    website: normalizeWebsite(row.website),
    mapsUrl: row.google_maps_url,
    menu: usesStandardField(kind, "menu") ? row.menu : null,
    prices: includePracticalDetails || usesStandardField(kind, "prices") ? row.prices : null,
    openingHours: includePracticalDetails || usesStandardField(kind, "opening_hours") ? row.opening_hours : null,
    ticketInfo: includePracticalDetails || usesStandardField(kind, "ticket_info") ? row.ticket_info : null,
    offers: usesStandardField(kind, "offers") ? row.offers : null,
    specialties: usesStandardField(kind, "specialties") ? row.specialties : null,
    audioGuideText: row.audio_guide_text,
    images: (details.images ?? []).map((image) => ({ ...image, url: imageUrl(image.url, { w: 800, h: 450 }) })),
    ...(details.partner ? { partner: true } : {}),
    ...(exclusiveOffers.length
      ? { exclusiveOffers: exclusiveOffers.map((o) => ({
          title: o.title, description: o.description, code: o.code, validTo: o.valid_to,
          ...(o.discount_label && { discountLabel: o.discount_label }),
          ...(o.remaining !== null && { remaining: o.remaining }),
        })) }
      : {}),
    lang,
  };
}

function normalizeWebsite(url: string | null): string | null {
  if (!url?.trim()) return null;
  const u = url.trim();
  return /^https?:\/\//i.test(u) ? u : `https://${u}`;
}

async function mapActivities(lang: Lang) {
  const rows = await query<{
    id: number; name: string; category: string | null; kind: PlaceKind | null; image: string | null;
    sponsored: boolean; google_maps_url: string | null; latitude: number | null; longitude: number | null;
  }>(
    `SELECT a.id, COALESCE(NULLIF(t.name, ''), a.name) AS name, a.category, a.kind,
            a.google_maps_url, a.latitude, a.longitude,
            (SELECT COALESCE(NULLIF(thumbnail_url, ''), image_url) FROM activity_images i WHERE i.activity_id = a.id
              ORDER BY is_main DESC NULLS LAST, id LIMIT 1) AS image,
            (${PARTNER_LABEL_SQL}) AS sponsored
       FROM activities a
       LEFT JOIN activity_translations t ON t.activity_id = a.id AND t.language_code = $1
      WHERE a.published AND ((a.latitude IS NOT NULL AND a.longitude IS NOT NULL) OR NULLIF(a.google_maps_url, '') IS NOT NULL)
      ORDER BY name, a.id`,
    [lang, dateInRome(), partnerDisclosureKey],
  );
  return rows.flatMap((row) => {
    const coords = row.latitude !== null && row.longitude !== null
      ? [row.latitude, row.longitude] as const : latLngFromMapsUrl(row.google_maps_url);
    if (!coords) return [];
    const [lat, lng] = coords;
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) return [];
    const point: MapPoint = { id: row.id, name: row.name, category: row.category, kind: PlaceKindSchema.safeParse(row.kind).data ?? null, lat, lng,
      ...(row.image && { image: row.image }), ...(row.sponsored && { sponsored: true }) };
    return [point];
  });
}

export async function listMapPoints(lang: Lang): Promise<MapPoint[]> {
  return mapActivities(lang);
}

export async function getPublicMap(lang: Lang) {
  const [activities, itineraries] = await Promise.all([mapActivities(lang), loadPublishedItineraries(lang)]);
  const routes: MapRoute[] = itineraries.flatMap(({ itinerary, stopIds }) => {
    const stops = itinerary.stops.flatMap((stop, index) => {
      if (stop.lat === undefined || stop.lng === undefined) return [];
      return [{
        id: stopIds[index]!, day: stop.day, number: index + 1, name: stop.title, lat: stop.lat, lng: stop.lng,
        ...(stop.activityId && { activityId: stop.activityId }),
        ...(stop.image && { image: stop.image }), ...(stop.address && { address: stop.address }),
      }];
    });
    return stops.length ? [{ id: itinerary.id, title: itinerary.title, stops }] : [];
  });
  return { points: activities, routes };
}

export async function getActivityCardById(id: number, lang: Lang, { includePracticalDetails = false } = {}): Promise<ActivityCard | null> {
  const rows = await query<ActivityRow>(`${SELECT_LOCALIZED} WHERE a.id = $2 AND a.published`, [lang, id]);
  return rows[0] ? toCard(rows[0], lang, includePracticalDetails) : null;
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
       SELECT DISTINCT category, 100 FROM activities WHERE published AND lower(category) = $2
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
