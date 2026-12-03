import type { ItineraryStopInput } from "./itinerary-input";
import type { VisitorItineraryHeader } from "./itinerary-visitor";

/** The free texts of an itinerary that a visitor reads, flattened so they can be translated in one call. */
export type ItineraryTexts = Record<string, string>;

type Header = Pick<VisitorItineraryHeader, "title" | "description" | "day_titles" | "duration_label" | "best_time" | "notes">;
type Stop = { id: number; stop: Pick<ItineraryStopInput, "title" | "activity_id" | "description" | "price_note" | "opening_hours" | "tip" | "travel_to_next"> };

const HEADER = ["title", "description", "duration_label", "best_time", "notes"] as const;
const STOP = ["description", "price_note", "opening_hours", "tip", "travel_to_next"] as const;

export function itineraryTexts(header: Header, stops: Stop[]): ItineraryTexts {
  const texts: ItineraryTexts = {};
  const put = (key: string, value: string | null | undefined) => { if (value?.trim()) texts[key] = value; };
  for (const key of HEADER) put(key, header[key]);
  (header.day_titles ?? []).forEach((title, index) => put(`day${index}`, title));
  for (const { id, stop } of stops) {
    // A stop linked to a place shows the place's own (already translated) name.
    if (!stop.activity_id) put(`s${id}.title`, stop.title);
    for (const key of STOP) put(`s${id}.${key}`, stop[key]);
  }
  return texts;
}

/** Replaces the Italian texts with the translated ones; anything missing stays Italian. */
export function applyItineraryTexts<H extends Header, S extends Stop>(header: H, stops: S[], texts: ItineraryTexts) {
  const pick = (key: string, fallback: string | null) => texts[key]?.trim() ? texts[key] : fallback;
  const translated = { ...header };
  for (const key of HEADER) (translated as Record<string, unknown>)[key] = pick(key, header[key] ?? null);
  translated.title = pick("title", header.title) ?? header.title;
  translated.day_titles = (header.day_titles ?? []).map((title, index) => pick(`day${index}`, title ?? null));
  return {
    header: translated,
    stops: stops.map((entry) => {
      const stop = { ...entry.stop };
      if (!stop.activity_id) stop.title = pick(`s${entry.id}.title`, stop.title) ?? stop.title;
      for (const key of STOP) (stop as Record<string, unknown>)[key] = pick(`s${entry.id}.${key}`, stop[key] ?? null);
      return { ...entry, stop };
    }),
  };
}
