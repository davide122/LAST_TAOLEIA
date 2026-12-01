/** Canonical public URL of the site, used in emails, sitemap and robots. */
export function siteUrl(): string {
  return (process.env.NEXT_PUBLIC_BASE_URL || "https://taoleia.com").replace(/\/+$/, "");
}
