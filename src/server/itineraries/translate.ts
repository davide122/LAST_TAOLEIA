import "server-only";
import { createHash } from "node:crypto";
import { after } from "next/server";
import { LANGUAGES, type Lang } from "@/lib/i18n";
import type { ItineraryTexts } from "@/lib/itinerary-translation";
import { itineraryTexts } from "@/lib/itinerary-translation";
import { translateFields } from "../ai/translate";
import { query } from "../db";
import { itineraryRows } from "./public";

export type StoredTranslation = { source: string; texts: ItineraryTexts };

/** Fingerprint of the Italian texts: a translation made from other texts is stale. */
export function textsHash(texts: ItineraryTexts) {
  const sorted = Object.keys(texts).sort().map((key) => [key, texts[key]]);
  return createHash("sha256").update(JSON.stringify(sorted)).digest("hex").slice(0, 16);
}

const CHUNK = 40;
const CONTEXT = "a day-by-day walking itinerary in a Taormina tourist guide (titles, short descriptions, tips, opening hours, price notes, how to get to the next stop)";

/** Translates the itinerary into every language whose stored translation is missing or stale. */
export async function translateItinerary(id: number, langs: Lang[] = LANGUAGES.filter((l) => l !== "it")) {
  const [row] = await itineraryRows("it", [id], false);
  if (!row) return;
  const texts = itineraryTexts(row, row.stops);
  const source = textsHash(texts);
  const stored = (row.translations ?? {}) as Partial<Record<Lang, StoredTranslation>>;
  for (const lang of langs) {
    if (lang === "it" || stored[lang]?.source === source) continue;
    const keys = Object.keys(texts);
    const translated: ItineraryTexts = {};
    for (let i = 0; i < keys.length; i += CHUNK) {
      const part = Object.fromEntries(keys.slice(i, i + CHUNK).map((key) => [key, texts[key]]));
      Object.assign(translated, await translateFields(part, lang, CONTEXT));
    }
    await query(
      `UPDATE itineraries SET translations = jsonb_set(translations, ARRAY[$2::text], $3::jsonb) WHERE id = $1`,
      [id, lang, JSON.stringify({ source, texts: translated } satisfies StoredTranslation)],
    );
  }
}

const recent = new Map<string, number>();

/**
 * Runs the translation after the response. Reads ask at most once per 10 minutes per itinerary
 * and language on this instance; a save from the backoffice always runs.
 */
export function scheduleItineraryTranslation(id: number, langs?: Lang[], { force = false } = {}) {
  const key = `${id}:${langs?.join(",") ?? "all"}`;
  if (!force && Date.now() - (recent.get(key) ?? 0) < 10 * 60_000) return;
  recent.set(key, Date.now());
  const run = () => translateItinerary(id, langs).catch((err) => console.error("[itineraries] translate", id, err));
  try {
    after(run);
  } catch {
    void run();
  }
}
