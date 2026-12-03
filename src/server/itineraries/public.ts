import "server-only";
import type { Lang } from "@/lib/i18n";
import type { ItineraryStopInput } from "@/lib/itinerary-input";
import { toVisitorItinerary, toVisitorStop, type LinkedItineraryPlace, type VisitorItineraryHeader } from "@/lib/itinerary-visitor";
import { cleanQuery, normalize, tokenize } from "../activities/text";
import { query } from "../db";
import { applyItineraryTexts, itineraryTexts } from "@/lib/itinerary-translation";
import { publicSlug } from "@/lib/public-links";
import { scheduleItineraryTranslation, textsHash, type StoredTranslation } from "./translate";

const dayWords = ["un|uno|one", "due|two", "tre|three", "quattro|four", "cinque|five", "sei|six", "sette|seven"];
const dayCount = new RegExp(`\\b(\\d{1,2}|${dayWords.join("|")})\\s+(?:giorn[oi]|days?)\\b`);
const genericWords = new Set(["giorno", "giorni", "day", "days", "visitare", "vedere", "visit", "fare", "cosa", "taormina", "itinerario", "itinerary", "percorso"]);

export async function suggestItineraries(topic: string, lang: Lang = "it") {
  const clean = normalize(cleanQuery(topic));
  const duration = dayCount.exec(clean);
  const words = tokenize(duration ? clean.replace(duration[0], "") : clean);
  const keywords = words.filter((word) => !genericWords.has(word));
  const days = duration ? Number(duration[1]) || (dayWords.findIndex((value) => value.split("|").includes(duration[1])) + 1) : null;
  if ((!days && !keywords.length) || (days !== null && (days < 1 || days > 14))) return [];

  const matches = await query<{ id: number }>(
    `WITH candidates AS (
       SELECT i.id, i.days,
              lower(concat_ws(' ', i.title, i.audience, i.duration_label, i.description, i.best_time,
                              string_agg(concat_ws(' ', s.title, t.name), ' '))) AS searchable
         FROM itineraries i JOIN itinerary_activities s ON s.itinerary_id = i.id
         LEFT JOIN activities a ON a.id = s.activity_id
         LEFT JOIN activity_translations t ON t.activity_id = a.id AND t.language_code = $3
        WHERE i.published AND (s.activity_id IS NULL OR a.published) AND ($1::int IS NULL OR i.days = $1)
        GROUP BY i.id
     ), scores AS (
       SELECT c.*, (SELECT count(*) FROM unnest($2::text[]) word WHERE c.searchable LIKE word) AS score
         FROM candidates c
     )
     SELECT id FROM scores WHERE cardinality($2::text[]) = 0 OR score > 0
      ORDER BY score DESC, days, id LIMIT 2`,
    [days, keywords.map((word) => `%${word}%`), lang],
  );
  if (!matches.length) return [];
  const itineraries = await loadPublishedItineraries(lang, matches.map(({ id }) => id));
  const byId = new Map(itineraries.map(({ itinerary }) => [itinerary.id, itinerary]));
  return matches.flatMap(({ id }) => {
    const itinerary = byId.get(id);
    return itinerary?.stops.length ? [itinerary] : [];
  });
}

type ItineraryRow = VisitorItineraryHeader & {
  id: number;
  translations?: unknown;
  stops: { id: number; stop: ItineraryStopInput; place: LinkedItineraryPlace | null }[];
};

export function itineraryRows(lang: Lang, ids: number[] | null, publishedOnly = true) {
  return query<ItineraryRow>(
    `SELECT i.id, i.title, i.description, i.days, i.day_titles, i.duration_label, i.best_time, i.difficulty, i.notes, i.cover_image,
            i.translations, COALESCE(s.stops, '[]'::jsonb) AS stops
       FROM itineraries i LEFT JOIN LATERAL (
         SELECT jsonb_agg(jsonb_build_object('id', s.id, 'stop', to_jsonb(s) - 'id', 'place',
                   CASE WHEN a.id IS NOT NULL THEN jsonb_build_object(
                     'id', a.id, 'baseName', a.name, 'name', COALESCE(NULLIF(t.name, ''), a.name),
                     'latitude', a.latitude, 'longitude', a.longitude, 'google_maps_url', a.google_maps_url,
                     'address', a.address, 'opening_hours', a.opening_hours,
                     'image', (SELECT image_url FROM activity_images WHERE activity_id = a.id AND NULLIF(image_url, '') IS NOT NULL
                               ORDER BY is_main DESC NULLS LAST, id LIMIT 1))
                   END) ORDER BY s.day_index, s.position NULLS LAST, s.start_time NULLS LAST, s.id) AS stops
           FROM itinerary_activities s
           LEFT JOIN activities a ON a.id = s.activity_id
           LEFT JOIN activity_translations t ON t.activity_id = a.id AND t.language_code = $1
          WHERE s.itinerary_id = i.id AND (s.activity_id IS NULL OR a.published)
       ) s ON true
      WHERE ($3::boolean IS FALSE OR i.published) AND ($2::int[] IS NULL OR i.id = ANY($2))
      ORDER BY i.title, i.id`,
    [lang, ids, publishedOnly],
  );
}

export async function loadPublishedItineraries(lang: Lang, ids: number[] | null = null) {
  const rows = await itineraryRows(lang, ids);
  return rows.map(({ id, stops: rawStops, translations, ...italian }) => {
    let header: VisitorItineraryHeader = italian;
    let stops = rawStops;
    if (lang !== "it") {
      const stored = (translations as Partial<Record<Lang, StoredTranslation>> | null)?.[lang];
      const texts = itineraryTexts(italian, rawStops);
      if (stored && stored.source === textsHash(texts)) ({ header, stops } = applyItineraryTexts(italian, rawStops, stored.texts));
      else if (Object.keys(texts).length) scheduleItineraryTranslation(id, [lang]);
    }
    const itinerary = toVisitorItinerary(header, id, stops.map(({ stop, place }) => toVisitorStop(stop, place ?? undefined)));
    // The link never changes with the language: the slug comes from the Italian title.
    return { itinerary: { ...itinerary, slug: publicSlug(id, italian.title) }, stopIds: rawStops.map((stop) => stop.id) };
  });
}

export async function getPublishedItinerary(id: number, lang: Lang) {
  const [result] = await loadPublishedItineraries(lang, [id]);
  return result?.itinerary ?? null;
}
