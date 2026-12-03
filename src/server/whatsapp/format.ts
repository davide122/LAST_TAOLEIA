import { availabilityLabel, ITINERARY, type Lang } from "@/lib/i18n";
import { euro, priceEstimate } from "@/lib/itinerary";
import type { ActivityCard, VisitorItinerary } from "@/lib/types";

/** WhatsApp formatting: *bold*, _italic_. Our _keywords_ already render as italics there. */

const clip = (s: string, n: number) => (s.length <= n ? s : `${s.slice(0, n - 1).trimEnd()}…`);

/** A place as a photo caption (max 1024 characters on WhatsApp). */
export function cardCaption(card: ActivityCard): string {
  const category = card.category?.split(/\s*[,;|–-]\s*/)[0]?.trim();
  const lines = [
    `*${card.name}*${card.partner ? " · Partner" : ""}`,
    category ?? "",
    availabilityLabel(card.availability, card.lang) ?? "",
    card.description ? clip(card.description.replace(/\s+/g, " "), 420) : "",
    card.openingHours ? `🕘 ${clip(card.openingHours.replace(/\s+/g, " "), 140)}` : "",
    card.address ? `📍 ${card.address}` : "",
    card.mapsUrl ? `🧭 ${card.mapsUrl}` : "",
    card.website ? `🌐 ${card.website}` : "",
  ].filter(Boolean);
  return clip(lines.join("\n"), 1024);
}

export function itineraryText(it: VisitorItinerary, lang: Lang = "it"): string {
  const copy = ITINERARY[lang];
  const days = new Map<number, string[]>();
  it.stops.forEach((s, i) => {
    const time = s.start && s.end ? `${s.start}–${s.end}` : s.start || (s.end && copy.until(s.end));
    const duration = s.duration != null && copy.minutes(s.duration);
    const price = s.price != null && (s.price === 0 ? copy.free : euro(s.price, lang));
    const line = [time || duration, s.title, price].filter(Boolean).join(" · ");
    const stops = days.get(s.day) ?? [];
    stops.push(`${i + 1}. ${line}`);
    days.set(s.day, stops);
  });
  const body = [...days.entries()].map(([day, stops]) => {
    const title = it.dayTitles?.[day - 1];
    return it.days > 1 || title
      ? `*${copy.day} ${day}${title ? ` · ${title}` : ""}*\n${stops.join("\n")}`
      : stops.join("\n");
  });
  const estimate = priceEstimate(it.stops.map(({ price }) => price));
  const total = it.totalPrice == null ? "" : `${copy.price(euro(it.totalPrice, lang))}${estimate.incomplete ? ` ${copy.incomplete}` : ""}`;
  return clip([`*${it.title}*`, it.description, total, ...body].filter(Boolean).join("\n\n"), 4000);
}
