import type { MetadataRoute } from "next";
import { siteUrl } from "@/lib/site";

import { publicSitemap } from "@/server/sharing/sitemap";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const publicEntries = process.env.DATABASE_URL ? await publicSitemap() : [];
  return [
    { url: `${siteUrl()}/`, changeFrequency: "weekly", priority: 1 },
    { url: `${siteUrl()}/per-le-attivita`, changeFrequency: "monthly", priority: 0.8 },
    { url: `${siteUrl()}/hotel`, changeFrequency: "monthly", priority: 0.8 },
    { url: `${siteUrl()}/esperienze`, changeFrequency: "monthly", priority: 0.8 },
    { url: `${siteUrl()}/visit`, changeFrequency: "monthly", priority: 0.8 },
    { url: `${siteUrl()}/newsletter`, changeFrequency: "yearly", priority: 0.3 },
    { url: `${siteUrl()}/privacy`, changeFrequency: "yearly", priority: 0.2 },
    { url: `${siteUrl()}/cookie`, changeFrequency: "yearly", priority: 0.2 },
    { url: `${siteUrl()}/come-funziona`, changeFrequency: "yearly", priority: 0.3 },
    ...publicEntries,
  ];
}
