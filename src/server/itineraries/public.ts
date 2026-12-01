import "server-only";
import type { Lang } from "@/lib/i18n";
import type { VisitorItinerary } from "@/lib/types";
import { cleanQuery, normalize, tokenize } from "../activities/text";
import { query, queryOne } from "../db";

const dayWords = ["un|uno|one", "due|two", "tre|three", "quattro|four", "cinque|five", "sei|six", "sette|seven"];
const dayCount = new RegExp(`\\b(\\d{1,2}|${dayWords.join("|")})\\s+(?:giorn[oi]|days?)\\b`);
const genericWords = new Set(["giorno", "giorni", "day", "days", "visitare", "vedere", "visit", "fare", "cosa", "taormina", "itinerario", "itinerary", "percorso"]);

export async function suggestItineraries(topic: string) {
  const clean = normalize(cleanQuery(topic));
  const duration = dayCount.exec(clean);
  const words = tokenize(duration ? clean.replace(duration[0], "") : clean);
  const keywords = words.filter((word) => !genericWords.has(word));
  const days = duration ? Number(duration[1]) || (dayWords.findIndex((value) => value.split("|").includes(duration[1])) + 1) : null;
  if ((!days && !keywords.length) || (days !== null && (days < 1 || days > 14))) return [];

  return query<{ id: number; title: string; days: number; duration_label: string | null; stops: string[] }>(
    `WITH candidates AS (
       SELECT i.id, i.title, i.days, i.duration_label,
              array_agg(s.title ORDER BY s.day_index, s.start_time, s.id) AS stops,
              lower(concat_ws(' ', i.title, i.audience, i.duration_label, i.description, string_agg(s.title, ' '))) AS searchable
         FROM itineraries i JOIN itinerary_activities s ON s.itinerary_id = i.id
         LEFT JOIN activities a ON a.id = s.activity_id
        WHERE i.published AND (s.activity_id IS NULL OR a.published) AND ($1::int IS NULL OR i.days = $1)
        GROUP BY i.id
     ), scores AS (
       SELECT c.*, (SELECT count(*) FROM unnest($2::text[]) word WHERE c.searchable LIKE word) AS score
         FROM candidates c
     )
     SELECT id, title, days, duration_label, stops FROM scores
      WHERE cardinality($2::text[]) = 0 OR score > 0
      ORDER BY score DESC, days, id LIMIT 2`,
    [days, keywords.map((word) => `%${word}%`)],
  );
}

export async function getPublishedItinerary(id: number, lang: Lang): Promise<VisitorItinerary | null> {
  return queryOne<VisitorItinerary>(
    `SELECT i.id, i.title, i.description, i.days, i.duration_label AS "durationLabel",
            COALESCE(jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
              'title', CASE WHEN lower(s.title) = lower(a.name) THEN COALESCE(NULLIF(t.name, ''), s.title) ELSE s.title END,
              'day', s.day_index + 1, 'start', s.start_time, 'end', s.end_time,
              'activityId', s.activity_id, 'description', s.description
            )) ORDER BY s.day_index, s.start_time, s.id) FILTER (WHERE s.id IS NOT NULL AND (s.activity_id IS NULL OR a.published)), '[]') AS stops
       FROM itineraries i
       LEFT JOIN itinerary_activities s ON s.itinerary_id = i.id
       LEFT JOIN activities a ON a.id = s.activity_id
       LEFT JOIN activity_translations t ON t.activity_id = a.id AND t.language_code = $2
      WHERE i.id = $1 AND i.published
      GROUP BY i.id`,
    [id, lang],
  );
}
