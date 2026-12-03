import "server-only";
import type { MetadataRoute } from "next";
import { publicAlternates, publicSlug, type PublicKind } from "@/lib/public-links";
import { query } from "../db";

export async function publicSitemap(): Promise<MetadataRoute.Sitemap> {
  const entries = await query<{ kind: PublicKind; id: number; title: string }>(
    `SELECT 'place' AS kind, id, name AS title FROM activities WHERE published
      UNION ALL SELECT 'itinerary', id, title FROM itineraries WHERE published
      UNION ALL SELECT 'event', id, title FROM taormina_events WHERE published AND starts_at >= now()
      ORDER BY kind, id`,
  );
  return entries.map(({ kind, id, title }) => {
    const languages = publicAlternates(kind, publicSlug(id, title));
    return { url: languages.en, alternates: { languages } };
  });
}
