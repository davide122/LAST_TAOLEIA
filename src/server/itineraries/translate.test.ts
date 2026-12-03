import { beforeAll, describe, expect, it, vi } from "vitest";
import { applyItineraryTexts, itineraryTexts } from "@/lib/itinerary-translation";

vi.mock("next/server", () => ({ after: () => { throw new Error("outside a request"); } }));
const calls: string[] = [];
vi.mock("../ai/translate", () => ({
  translateFields: async (fields: Record<string, string>, lang: string) => {
    calls.push(lang);
    return Object.fromEntries(Object.entries(fields).map(([k, v]) => [k, `[${lang}] ${v}`]));
  },
}));

beforeAll(() => {
  process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
});

const header = { title: "Taormina in un giorno", description: "Il meglio", day_titles: ["Dal teatro al mare"], duration_label: "Una giornata", best_time: null, notes: null };
const stops = [
  { id: 1, stop: { title: "Teatro Antico", activity_id: 13, description: null, price_note: "intero", opening_hours: null, tip: "Arriva presto", travel_to_next: null } },
  { id: 2, stop: { title: "Spiaggia libera", activity_id: null, description: "Sabbia e sassi", price_note: null, opening_hours: null, tip: null, travel_to_next: "Funivia" } },
];

describe("itinerary texts", () => {
  it("collects only free texts, and the title only of stops without a linked place", () => {
    expect(itineraryTexts(header, stops)).toEqual({
      title: "Taormina in un giorno", description: "Il meglio", duration_label: "Una giornata", day0: "Dal teatro al mare",
      "s1.price_note": "intero", "s1.tip": "Arriva presto",
      "s2.title": "Spiaggia libera", "s2.description": "Sabbia e sassi", "s2.travel_to_next": "Funivia",
    });
  });
  it("applies translations and keeps Italian where one is missing", () => {
    const { header: h, stops: s } = applyItineraryTexts(header, stops, { title: "Taormina in one day", "s2.title": "Free beach", "s1.title": "ignored" });
    expect(h.title).toBe("Taormina in one day");
    expect(h.description).toBe("Il meglio");
    expect(s[0]!.stop.title).toBe("Teatro Antico");
    expect(s[1]!.stop.title).toBe("Free beach");
    expect(s[1]!.stop.travel_to_next).toBe("Funivia");
  });
});

describe("itinerary translation", () => {
  it("translates once, serves the translation, and goes stale when the Italian changes", async () => {
    const { query } = await import("../db");
    const { translateItinerary } = await import("./translate");
    const { getPublishedItinerary } = await import("./public");
    const [{ id }] = await query<{ id: number }>(
      `INSERT INTO itineraries (title, description, days, duration_label, published) VALUES ('Giro breve', 'Due passi', 1, 'Mezza giornata', true) RETURNING id`);
    await query(`INSERT INTO itinerary_activities (itinerary_id, day_index, position, title, tip) VALUES ($1, 0, 0, 'Belvedere', 'Al tramonto')`, [id]);

    await translateItinerary(id, ["en"]);
    await translateItinerary(id, ["en"]);
    expect(calls.filter((l) => l === "en")).toHaveLength(1);

    const en = await getPublishedItinerary(id, "en");
    expect(en?.title).toBe("[en] Giro breve");
    expect(en?.durationLabel).toBe("[en] Mezza giornata");
    expect(en?.stops[0]?.title).toBe("[en] Belvedere");
    expect(en?.stops[0]?.tip).toBe("[en] Al tramonto");
    expect(en?.slug).toBe(`${id}-giro-breve`);
    expect((await getPublishedItinerary(id, "it"))?.title).toBe("Giro breve");

    await query(`UPDATE itineraries SET title = 'Giro lungo' WHERE id = $1`, [id]);
    expect((await getPublishedItinerary(id, "en"))?.title).toBe("Giro lungo");
    await vi.waitFor(async () => expect((await getPublishedItinerary(id, "en"))?.title).toBe("[en] Giro lungo"));
  });
});
