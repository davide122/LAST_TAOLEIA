import "server-only";
import type { Lang } from "@/lib/i18n";
import { localizeEditorial, type EditorialTranslations } from "../admin/editorial-input";
import { query } from "../db";

type UpcomingEventRow = {
  id: number;
  title: string;
  description: string | null;
  category: string;
  starts_at: Date;
  ends_at: Date | null;
  venue_name: string | null;
  activity_id: number | null;
  address: string | null;
  latitude: number | null;
  longitude: number | null;
  image_url: string | null;
  ticket_url: string | null;
  price_label: string | null;
  sponsored: boolean;
  source_name: string | null;
  translations: EditorialTranslations | null;
};

/** Half-open interval for start times. Sponsorship resolves chronological ties. */
export async function listUpcomingEvents({ lang, from, to, category, limit }: {
  lang: Lang; from: Date | string; to: Date | string; category?: string; limit: number;
}) {
  const start = new Date(from);
  const end = new Date(to);
  if (!(start < end) || !Number.isInteger(limit) || limit < 1) return [];
  const rows = await query<UpcomingEventRow>(
    `SELECT e.id::int, e.title, e.description, e.category, e.starts_at, e.ends_at, e.venue_name,
            a.id AS activity_id, e.address, e.latitude::float8, e.longitude::float8, e.image_url, e.ticket_url, e.price_label,
            e.sponsored, e.source_name, e.translations
       FROM taormina_events e LEFT JOIN activities a ON a.id = e.activity_id AND a.published
      WHERE e.published AND e.starts_at >= $1::timestamptz AND e.starts_at < $2::timestamptz
        AND ($3::text IS NULL OR lower(e.category) = lower($3))
      ORDER BY e.starts_at, e.sponsored DESC NULLS LAST, e.id
      LIMIT $4`,
    [start.toISOString(), end.toISOString(), category?.trim() || null, Math.min(limit, 100)],
  );
  return rows.map(({ starts_at, ends_at, ...row }) => ({
    ...localizeEditorial(row, lang),
    starts_at: starts_at.toISOString(), ends_at: ends_at?.toISOString() ?? null,
  }));
}

type EventPageRow = Pick<UpcomingEventRow, "id" | "title" | "description" | "category" | "starts_at" | "ends_at" |
  "venue_name" | "activity_id" | "address" | "image_url" | "ticket_url" | "price_label" | "source_name" | "translations"> & {
  place_name: string | null;
  place_base_name: string | null;
  place_image: string | null;
  source_url: string | null;
};

export async function getPublishedEvent(id: number, lang: Lang) {
  const [row] = await query<EventPageRow>(
    `SELECT e.id, e.title, e.description, e.category, e.starts_at, e.ends_at, e.venue_name,
            a.id AS activity_id, a.name AS place_base_name, COALESCE(NULLIF(t.name, ''), a.name) AS place_name,
            COALESCE(NULLIF(e.address, ''), a.address) AS address, e.image_url, e.ticket_url, e.price_label,
            e.source_name, e.source_url, e.translations,
            (SELECT image_url FROM activity_images WHERE activity_id = a.id AND NULLIF(image_url, '') IS NOT NULL
              ORDER BY is_main DESC NULLS LAST, id LIMIT 1) AS place_image
       FROM taormina_events e
       LEFT JOIN activities a ON a.id = e.activity_id AND a.published
       LEFT JOIN activity_translations t ON t.activity_id = a.id AND t.language_code = $2
      WHERE e.id = $1 AND e.published AND e.starts_at >= now()`, [id, lang],
  );
  return row ? { ...localizeEditorial(row, lang), baseTitle: row.title } : null;
}
