import type { Metadata } from "next";
import { LANGUAGES, PUBLIC_PAGE, type Lang } from "./i18n";
import { publicAlternates, publicPath, type PublicKind } from "./public-links";
import { siteUrl } from "./site";

const siteName = "Taoleia · That's Taormina";
const locales = { it: "it_IT", en: "en_GB", fr: "fr_FR", es: "es_ES", de: "de_DE" };
export const socialSize = { width: 1200, height: 630 };
export const homeSocialPath = "/opengraph-image";
export type SocialCard = {
  kind: PublicKind;
  slug: string;
  lang: Lang;
  title: string;
  description: string | null;
  subtitle?: string;
  photos?: (string | null | undefined)[];
};

export function socialDescription(value: string | null) {
  const text = (value ?? "")
    .replace(/<[^>]*>/g, " ")
    .replace(/&(?:nbsp|#160);/gi, " ")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/(?:https?:\/\/|www\.|mailto:|tel:)\S+|\b[\w.%+-]+@[\w.-]+\.[a-z]{2,}\b/giu, " ")
    .replace(/\b(?:[\w-]+\.)+[a-z]{2,63}(?:\/\S*)?(?![\w-])/giu, " ")
    .replace(/(?:\+\d{1,3}[ .-]?)?(?:\(\d{2,4}\)|\d)[\d ().-]{5,}\d/g, (candidate) =>
      candidate.replace(/\D/g, "").length >= 7 && !/^\d{4}-\d{2}-\d{2}$/.test(candidate) ? " " : candidate)
    .replace(/\b(?:tel(?:ephone|efono|éfono)?|phone|tél(?:éphone)?|telefon)\s*[:.]?\s*(?=[.,;]|$)/gi, "")
    .replace(/\s+([,.;!?])/g, "$1")
    .replace(/^[\s.,;:|–-]+|[\s,;:|–-]+$/g, "")
    .replace(/\s+/g, " ")
    .trim();
  const sentences = Array.from(new Intl.Segmenter(undefined, { granularity: "sentence" }).segment(text));
  const summary = sentences.slice(0, 2).map(({ segment }) => segment).join("").trim();
  const characters = Array.from(summary);
  if (characters.length <= 160) return summary;
  const cut = characters.slice(0, 159).join("");
  return `${(cut.replace(/\s+\S*$/, "") || cut).trimEnd()}…`;
}

export function socialImage(path: string, alt: string) {
  return { url: new URL(path, siteUrl()).href, ...socialSize, alt, type: "image/jpeg" };
}

export function publicMetadata(card: SocialCard): Metadata {
  const { kind, slug, lang } = card;
  const title = `${card.title} · Taoleia`;
  const description = socialDescription(card.description) || PUBLIC_PAGE[lang].meta[kind];
  const languages = publicAlternates(kind, slug);
  const url = languages[lang];
  const image = socialImage(`${publicPath(kind, slug)}/opengraph-image.jpg?lang=${lang}`, title);
  return {
    title,
    description,
    alternates: { canonical: url, languages },
    openGraph: {
      type: "website", url, siteName, title, description, locale: locales[lang],
      alternateLocale: LANGUAGES.filter((other) => other !== lang).map((other) => locales[other]),
      images: [image],
    },
    twitter: { card: "summary_large_image", title, description, images: [image] },
  };
}

export function homeSocialMetadata(title: string, description: string): Metadata {
  const image = socialImage(homeSocialPath, siteName);
  return {
    openGraph: {
      type: "website", url: new URL("/", siteUrl()).href, siteName, title, description,
      locale: locales.en, alternateLocale: LANGUAGES.filter((lang) => lang !== "en").map((lang) => locales[lang]),
      images: [image],
    },
    twitter: { card: "summary_large_image", title, description, images: [image] },
  };
}
