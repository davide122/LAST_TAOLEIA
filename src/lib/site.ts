/** The production address. Vercel's NEXT_PUBLIC_BASE_URL is set to a localhost value, so it cannot be trusted there. */
export const PRODUCTION_URL = "https://www.taoleia.it";

/** Canonical public URL of the site, used in emails, sitemap, robots and link previews. */
export function siteUrl(): string {
  const configured = (process.env.NEXT_PUBLIC_BASE_URL || "").replace(/\/+$/, "");
  const onProduction = (process.env.VERCEL_ENV || process.env.NEXT_PUBLIC_VERCEL_ENV) === "production";
  if (!configured || (onProduction && /\/\/(localhost|127\.0\.0\.1)\b/.test(configured))) return PRODUCTION_URL;
  return configured;
}
