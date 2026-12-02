import type { MetadataRoute } from "next";
import { siteUrl } from "@/lib/site";

export default function sitemap(): MetadataRoute.Sitemap {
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
  ];
}
