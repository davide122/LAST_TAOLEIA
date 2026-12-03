import { isLang, LANGUAGES, type Lang } from "./i18n";
import { siteUrl } from "./site";

export type PublicKind = "place" | "itinerary" | "event";
export const PUBLIC_LANG_HEADER = "x-taoleia-public-language";

export function publicLanguage(value: unknown): Lang {
  return isLang(value) ? value : "en";
}

export function publicId(value: string) {
  if (!/^\d+$/.test(value)) return null;
  const id = Number(value);
  return Number.isInteger(id) && id > 0 && id <= 2147483647 ? id : null;
}

export function publicSlug(id: number, title: string) {
  const name = title.normalize("NFKD").toLowerCase().replace(/\p{M}/gu, "")
    .replace(/['’]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  return name ? `${id}-${name}` : String(id);
}

export function publicPath(kind: PublicKind, slug: string, lang?: Lang) {
  return `/${kind}/${slug}${lang ? `?lang=${lang}` : ""}`;
}

export function publicAlternates(kind: PublicKind, slug: string) {
  const base = `${siteUrl()}${publicPath(kind, slug)}`;
  return Object.fromEntries([...LANGUAGES.map((lang) => [
    lang, lang === "en" ? base : `${base}?lang=${lang}`,
  ]), ["x-default", base]]);
}

export function appPath(lang: Lang, params: Record<string, string> = {}) {
  return `/?${new URLSearchParams({ lang, ...params })}`;
}
