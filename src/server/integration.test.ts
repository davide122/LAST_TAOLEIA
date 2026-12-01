/**
 * Integration tests against a real Postgres seeded like production.
 * Skipped unless TEST_DATABASE_URL is set; see README "Testing".
 * NEVER point TEST_DATABASE_URL at the production database: these tests write data.
 */
import { beforeAll, describe, expect, it, vi } from "vitest";

const url = process.env.TEST_DATABASE_URL;
const run = url ? describe : describe.skip;

beforeAll(() => {
  if (url) process.env.DATABASE_URL = url;
});

// Insights swallow errors to keep the dashboard up; in tests we want them loud.
const consoleError = vi.spyOn(console, "error");

run("activity search", () => {
  it("opens an exact name, with or without the business prefix", async () => {
    const { searchActivity } = await import("./activities/search");
    const r = await searchActivity("Teatro Antico di Taormina", "it");
    expect(r.status).toBe("found");
    const r2 = await searchActivity("Le Naumachie", "it");
    expect(r2.status === "found" && r2.card.name).toBe("Ristorante Le Naumachie");
  });

  it("finds the Italian name while chatting in English and returns the English card", async () => {
    const { searchActivity } = await import("./activities/search");
    const r = await searchActivity("Teatro Antico di Taormina", "en");
    expect(r.status === "found" && r.card.name).toBe("Ancient Theatre of Taormina");
    expect(r.status === "found" && r.card.images[0]?.url).toBe("https://example.com/teatro.jpg");
  });

  it("opens a partial Italian name while chatting in English", async () => {
    const { searchActivity } = await import("./activities/search");
    const r = await searchActivity("Teatro Antico", "en");
    expect(r.status === "found" && r.card.name).toBe("Ancient Theatre of Taormina");
  });

  it("opens a place whose name contains a generic keyword", async () => {
    // Regression: "Teatro" is a keyword of the category Eventi in production.
    const { searchActivity } = await import("./activities/search");
    const r = await searchActivity("Teatro Antico", "it");
    expect(r.status === "found" && r.card.id).toBe(1);
  });

  it("treats a bare category as too general, in any language", async () => {
    const { searchActivity } = await import("./activities/search");
    expect((await searchActivity("spiagge", "it")).status).toBe("too_general");
    expect((await searchActivity("beaches", "en")).status).toBe("too_general");
  });

  it("does not invent matches", async () => {
    const { searchActivity } = await import("./activities/search");
    expect((await searchActivity("pizzeria su marte", "it")).status).toBe("not_found");
  });
});

run("admin data", () => {
  it("creates and updates an activity with exactly one main image", async () => {
    const { saveActivity, getActivity, ActivityInput } = await import("./admin/activities");
    const input = ActivityInput.parse({
      name: "Museo di prova",
      category: "Musei",
      images: [
        { url: "https://example.com/a.jpg", description: null, is_main: false },
        { url: "https://example.com/b.jpg", description: null, is_main: false },
      ],
    });
    const id = await saveActivity(null, input);
    let saved = await getActivity(id);
    expect(saved?.images.filter((i) => i.is_main)).toHaveLength(1);

    await saveActivity(id, { ...input, name: "Museo rinominato", images: [{ ...input.images[1]!, is_main: true }] });
    saved = await getActivity(id);
    expect(saved?.name).toBe("Museo rinominato");
    expect(saved?.images.map((i) => i.url)).toEqual(["https://example.com/b.jpg"]);
  });

  it("upserts translations", async () => {
    const { saveTranslation, getTranslations } = await import("./admin/activities");
    const fields = { name: "Isola Bella", description: "The pearl", menu: null, prices: null, audio_guide_text: null };
    await saveTranslation(2, "en", fields);
    await saveTranslation(2, "en", { ...fields, description: "The pearl of the Ionian" });
    expect((await getTranslations(2)).en?.description).toBe("The pearl of the Ionian");
  });

  it("adds keywords once, case-insensitively", async () => {
    const { addKeywords, listKeywordGroups } = await import("./admin/keywords");
    expect(await addKeywords("Spiagge", ["Lido", "lido", "spiaggia"])).toBe(1);
    const group = (await listKeywordGroups()).find((g) => g.category === "Spiagge");
    expect(group?.keywords.map((k) => k.keyword)).toContain("Lido");
    expect(group?.categoryTranslations.en).toBe("Beaches");
  });

  it("saves an itinerary with its stops", async () => {
    const { saveItinerary, getItinerary, ItineraryInput } = await import("./admin/itineraries");
    const input = ItineraryInput.parse({
      title: "Taormina in un giorno",
      description: "",
      days: 2,
      cover_image: "",
      stops: [
        { title: "Teatro Antico", day_index: 0, start_time: "09:00", end_time: "11:00", description: "" },
        { title: "Isola Bella", day_index: 1, start_time: "10:00", end_time: "13:00", description: "" },
      ],
    });
    const id = await saveItinerary(null, input);
    expect((await getItinerary(id))?.stops).toHaveLength(2);
  });

  it("never deletes yourself or the last admin", async () => {
    const { deleteAdmin, listAdmins } = await import("./admin/people");
    const [me] = await listAdmins();
    expect(await deleteAdmin(me!.id, me!.id)).toBe("self");
    expect(await deleteAdmin(me!.id, -1)).toBe("last");
  });
});

run("conversations and analytics", () => {
  it("logs a conversation under an opaque session id and reuses it", async () => {
    const { ensureConversation, logMessages } = await import("./conversations");
    const sessionId = crypto.randomUUID();
    const id = await ensureConversation({ sessionId, responseId: "resp_1", lang: "it", userAgent: "test" });
    expect(id).toBeTypeOf("number");
    await logMessages(id, [
      { role: "user", content: "Parlami del Teatro Antico" },
      { role: "assistant", content: "Ecco a te: Teatro Antico", metadata: { cards: [{ id: 1, name: "Teatro Antico di Taormina" }] } },
    ]);
    expect(await ensureConversation({ sessionId, responseId: "resp_2", lang: "it", userAgent: "test" })).toBe(id);
  });

  it("runs every dashboard query without SQL errors", async () => {
    consoleError.mockClear();
    const insights = await import("./admin/insights");
    const overview = await insights.getOverview();
    expect(overview.cardsOpened30d).toBeGreaterThanOrEqual(1);
    expect((await insights.conversationsPerDay(30)).length).toBe(30);
    expect(await insights.topCards()).toContainEqual({ id: 1, name: "Teatro Antico di Taormina", count: expect.any(Number) });
    await insights.languagesSplit();
    await insights.topTerms();
    await insights.unansweredHints();
    const list = await insights.listConversations({ page: 1, q: "teatro" });
    expect(list.total).toBeGreaterThanOrEqual(1);
    expect(consoleError).not.toHaveBeenCalled();
  });
});

run("newsletter", () => {
  it("confirms a token issued by the old site exactly once", async () => {
    const { confirmSubscription } = await import("./newsletter");
    expect(await confirmSubscription("11111111-1111-4111-8111-111111111111")).toBe("old@sub.test");
    expect(await confirmSubscription("11111111-1111-4111-8111-111111111111")).toBeNull();
    expect(await confirmSubscription("not-a-token")).toBeNull();
  });
});

run("map positions", () => {
  it("backfills coordinates and the public map uses them", async () => {
    const { backfillCoordinates } = await import("./admin/activities");
    const { listMapPoints } = await import("./activities/repository");
    const result = await backfillCoordinates();
    expect(result.updated).toBeGreaterThanOrEqual(2);
    expect(result.failed).toContain("Ristorante Le Naumachie");
    const points = await listMapPoints("it");
    expect(points.find((p) => p.id === 1)?.position).toEqual([37.8523, 15.292]);
    expect((await backfillCoordinates()).updated).toBe(0); // idempotent
  });
});
