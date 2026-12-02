import { availabilityLabel } from "@/lib/i18n";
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

export function itineraryText(it: VisitorItinerary): string {
  const days = new Map<number, string[]>();
  it.stops.forEach((s, i) => days.set(s.day, [...(days.get(s.day) ?? []), `${i + 1}. ${s.start} · ${s.title}`]));
  const body = [...days.entries()].map(([day, stops]) => (days.size > 1 ? `*Giorno ${day}*\n${stops.join("\n")}` : stops.join("\n")));
  return clip([`*${it.title}*`, it.description ?? "", ...body].filter(Boolean).join("\n\n"), 4000);
}
