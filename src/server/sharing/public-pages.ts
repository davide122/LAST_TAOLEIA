import "server-only";
import { cache } from "react";
import { permanentRedirect } from "next/navigation";
import { ITINERARY, PUBLIC_PAGE, SPEECH_LOCALES, type Lang } from "@/lib/i18n";
import { itineraryDisplay } from "@/lib/itinerary-display";
import { guessPlaceKind, PLACE_KINDS } from "@/lib/place-kinds";
import { publicId, publicLanguage, publicPath, publicSlug, type PublicKind } from "@/lib/public-links";
import type { SocialCard } from "@/lib/social-metadata";
import { getActivityCardById } from "../activities/repository";
import { getPublishedItinerary } from "../itineraries/public";
import { getPublishedEvent } from "../events/public";

const placeById = cache((id: number, lang: Lang) => getActivityCardById(id, lang, { includePracticalDetails: true }));
const itineraryById = cache(getPublishedItinerary);
const eventById = cache(getPublishedEvent);

type PublicPageProps = {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ lang?: string | string[] }>;
};

export async function pageParams(props: PublicPageProps) {
  const [{ slug }, search] = await Promise.all([props.params, props.searchParams]);
  const lang = publicLanguage(Array.isArray(search.lang) ? search.lang[0] : search.lang);
  return { slug, lang, explicitLanguage: search.lang !== undefined };
}

export function requireCanonical(kind: PublicKind, params: Awaited<ReturnType<typeof pageParams>>, canonicalSlug: string) {
  if (params.slug !== canonicalSlug) {
    permanentRedirect(publicPath(kind, canonicalSlug, params.explicitLanguage ? params.lang : undefined));
  }
}

export function placeCategory(card: NonNullable<Awaited<ReturnType<typeof placeById>>>, lang: Lang) {
  const kind = card.kind ?? guessPlaceKind(card.category);
  return kind ? PLACE_KINDS[kind].label[lang] : card.category?.split(/\s*[,;|–-]\s*/)[0] || PUBLIC_PAGE[lang].place;
}

export async function publicPlace(slug: string, lang: Lang) {
  const id = publicId(slug.split("-", 1)[0]);
  const card = id == null ? null : await placeById(id, lang);
  return card ? {
    card,
    social: {
      kind: "place", lang, slug: card.slug ?? publicSlug(card.id, card.name), title: card.name, description: card.description,
      subtitle: placeCategory(card, lang), photos: card.images.map(({ url }) => url),
    } satisfies SocialCard,
  } : null;
}

export async function publicItinerary(slug: string, lang: Lang) {
  const id = publicId(slug.split("-", 1)[0]);
  const itinerary = id == null ? null : await itineraryById(id, lang);
  if (!itinerary) return null;
  const display = itineraryDisplay(itinerary, lang);
  return {
    itinerary, display,
    social: {
      kind: "itinerary", lang, slug: itinerary.slug ?? publicSlug(itinerary.id, itinerary.title), title: itinerary.title,
      description: itinerary.description,
      subtitle: [display.duration, display.difficulty, display.price && ITINERARY[lang].price(display.price)].filter(Boolean).join(" · "),
      photos: [itinerary.cover, ...itinerary.stops.map((stop) => stop.image)],
    } satisfies SocialCard,
  };
}

export function eventTime(date: Date, lang: Lang) {
  return new Intl.DateTimeFormat(SPEECH_LOCALES[lang], {
    dateStyle: "long", timeStyle: "short", timeZone: "Europe/Rome",
  }).format(date);
}

export async function publicEvent(slug: string, lang: Lang) {
  const id = publicId(slug.split("-", 1)[0]);
  const event = id == null ? null : await eventById(id, lang);
  if (!event) return null;
  return {
    event,
    social: {
      kind: "event", lang, slug: publicSlug(event.id, event.baseTitle), title: event.title, description: event.description,
      subtitle: eventTime(event.starts_at, lang), photos: [event.place_image, event.image_url],
    } satisfies SocialCard,
  };
}
