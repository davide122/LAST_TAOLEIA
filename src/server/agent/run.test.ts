/**
 * End-to-end test of one chat turn: a fake OpenAI Responses API (real SSE
 * protocol) asks for a card, the real search finds it in the test database,
 * and the model then answers in streamed text.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { ActivityCard } from "@/lib/types";

type Req = { body: Record<string, unknown> };
const requests: Req[] = [];
function sse(events: [string, unknown][]) {
  const stream = new ReadableStream({
    start(controller) {
      const encoder = new TextEncoder();
      for (const [event, data] of events) controller.enqueue(encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`));
      controller.close();
    },
  });
  return new Response(stream, { headers: { "Content-Type": "text/event-stream" } });
}

beforeAll(() => {
  const baseUrl = "https://openai.test/v1";
  vi.stubEnv("OPENAI_BASE_URL", baseUrl);
  vi.stubEnv("OPENAI_API_KEY", "test-key");
  vi.stubGlobal("fetch", async (input: string, init?: RequestInit) => {
    if (input !== `${baseUrl}/responses` || typeof init?.body !== "string") throw new Error(`Unexpected request to ${input}`);
    const body = JSON.parse(init.body);
    requests.push({ body });

    if (body.text?.format?.type === "json_schema") {
      const fields = JSON.parse(body.input);
      const out = Object.fromEntries(Object.entries(fields).map(([k, v]) => [k, v ? `EN ${v}` : ""]));
      return Response.json({ output: [{ type: "message", content: [{ type: "output_text", text: JSON.stringify(out) }] }] });
    }

    if (body.previous_response_id === "resp_expired") {
      return Response.json({ error: { code: "previous_response_not_found" } }, { status: 400 });
    }

    const previous = body.previous_response_id;
    const message = body.input[0].content;
    const scripted = message === "Itinerario di prova" || previous === "resp_itinerarySearch"
      ? { id: previous ? "resp_itineraryCard" : "resp_itinerarySearch", name: previous ? "open_itinerary" : "suggest_itinerary",
          args: previous ? { itinerary_id: 1 } : { topic: "un giorno coppie" } }
      : message === "Prenota Isola Bella"
        ? { id: "resp_booking", name: "request_booking", args: { activity_id: 2 } }
        : null;
    if (scripted) {
      return sse([["response.completed", {
        type: "response.completed",
        response: { id: scripted.id, output: [{ type: "function_call", call_id: "call_1", name: scripted.name, arguments: JSON.stringify(scripted.args) }] },
      }]]);
    }

    if (!body.previous_response_id) {
      const broad = body.input[0].content === "Dove mangiare stasera?";
      const id = broad ? "resp_suggest" : "resp_A";
      const call = broad
        ? { name: "suggest_places", arguments: JSON.stringify({ topic: "ristoranti", max: 1 }) }
        : { name: "open_activity_card", arguments: JSON.stringify({ query: "Teatro Antico" }) };
      return sse([
        ["response.created", { type: "response.created", response: { id } }],
        ["response.completed", {
          type: "response.completed",
          response: { id, output: [{ type: "function_call", call_id: "call_1", ...call }] },
        }],
      ]);
    }

    const broad = body.previous_response_id === "resp_suggest";
    return sse([
      ["response.created", { type: "response.created", response: { id: "resp_B" } }],
      ["response.output_text.delta", { type: "response.output_text.delta", delta: broad ? "Per cena ti consiglio " : "Ecco a te: " }],
      ["response.output_text.delta", { type: "response.output_text.delta", delta: broad ? "_Ristorante Le Naumachie_." : "Teatro Antico di Taormina" }],
      ["response.completed", { type: "response.completed", response: { id: "resp_B", output: [{ type: "message" }] } }],
    ]);
  });
});

afterAll(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("runAgentTurn", () => {
  it("runs the tool loop: card to the browser, short summary to the model, streamed reply", async () => {
    const { runAgentTurn } = await import("./run");
    const cards: ActivityCard[] = [];
    const deltas: string[] = [];

    const result = await runAgentTurn({
      message: "Parlami del Teatro Antico",
      lang: "it",
      previousResponseId: null,
      signal: new AbortController().signal,
      callbacks: { onResponseId: () => {}, onText: (d) => deltas.push(d), onCard: (c) => cards.push(c) },
    });

    expect(cards).toHaveLength(1);
    expect(cards[0]).toMatchObject({ id: 1, name: "Teatro Antico di Taormina", openingHours: "9:00 - 19:00" });
    expect(deltas.join("")).toBe("Ecco a te: Teatro Antico di Taormina");
    expect(result).toEqual({ responseId: "resp_B", text: "Ecco a te: Teatro Antico di Taormina" });

    const [first, second] = requests.filter((r) => !r.body.text);
    expect(first!.body.tool_choice).toBe("auto");
    expect(String(first!.body.instructions)).toContain("Reply only in Italian");
    expect(second!.body.previous_response_id).toBe("resp_A");
    const output = (second!.body.input as { call_id: string; output: string }[])[0]!;
    expect(output.call_id).toBe("call_1");
    // The model gets only what it needs, never the whole card.
    const sent = JSON.parse(output.output);
    expect(sent).toMatchObject({ status: "found", id: 1, name: "Teatro Antico di Taormina", category: "Siti storici",
      reservable: false, availability: { status: "open" } });
    // A few facts to talk about, but no contacts or links.
    expect(sent.facts).toContain("vista sull'Etna");
    expect(JSON.stringify(sent)).not.toMatch(/https?:|phone|website/i);
  });

  it("suggests a tappable venue for a broad request with no payments or cards in the tool output", async () => {
    const { runAgentTurn } = await import("./run");
    const { query } = await import("../db");
    await query("UPDATE activities SET attributes = $1 WHERE id = 3", [{ reservable: true, booking_email: "private@example.test" }]);
    const before = requests.length;
    const cards: ActivityCard[] = [];
    const deltas: string[] = [];
    await runAgentTurn({
      message: "Dove mangiare stasera?",
      lang: "it",
      previousResponseId: null,
      signal: new AbortController().signal,
      callbacks: { onResponseId: () => {}, onText: (delta) => deltas.push(delta), onCard: (card) => cards.push(card) },
    });

    expect(deltas.join("")).toBe("Per cena ti consiglio _Ristorante Le Naumachie_.");
    expect(cards).toEqual([]);
    const [first, second] = requests.slice(before);
    expect(first?.body.tools).toContainEqual(expect.objectContaining({
      name: "suggest_places",
      strict: true,
      parameters: expect.objectContaining({ required: ["topic", "max"], additionalProperties: false }),
    }));
    expect(second?.body.previous_response_id).toBe("resp_suggest");
    const input = second?.body.input as { output: string }[];
    expect(JSON.parse(input[0]!.output)).toEqual({
      options: [{ id: 3, name: "Ristorante Le Naumachie", category: "Ristoranti", where: "Via Naumachie", short_hint: "Cucina siciliana nel centro storico.",
        reservable: true, availability: { status: "open" } }],
    });
  });
});

describe("visitor forms and itineraries", () => {
  it("offers a booking form only for explicitly reservable places", async () => {
    const { runAgentTurn } = await import("./run");
    const { query } = await import("../db");
    const onBooking = vi.fn();
    const turn = () => runAgentTurn({
      message: "Prenota Isola Bella", lang: "it", previousResponseId: null, signal: new AbortController().signal,
      callbacks: { onResponseId() {}, onText() {}, onCard() {}, onBooking },
    });
    await turn();
    expect(onBooking).not.toHaveBeenCalled();
    await query("UPDATE activities SET attributes = $1 WHERE id = $2", [{ reservable: true }, 2]);
    await turn();
    expect(onBooking).toHaveBeenCalledExactlyOnceWith({ id: 2, name: "Isola Bella" });
  });

  it("excludes drafts from suggestions and rejects a direct draft ID in the itinerary tool", async () => {
    const { runAgentTurn } = await import("./run");
    const { saveItinerary, ItineraryInput } = await import("../admin/itineraries");
    const draft = ItineraryInput.parse({
      title: "Nuovo test coppie", description: "", days: 1, cover_image: "",
      stops: [{ title: "Isola Bella", description: "", day_index: 0, start_time: "09:00", end_time: "10:00" }],
    });
    const first = await saveItinerary(null, draft);
    expect(first).toBe(1);
    const published = await saveItinerary(null, {
      ...draft, title: "Giornata al mare per coppie", published: true, best_time: "Al mattino", difficulty: "easy",
      stops: [{ ...draft.stops[0], price_eur: 6, tip: "Visita la baia prima di pranzo. https://example.test/visite +39 0942 123456" }],
    });
    const onItinerary = vi.fn();
    const before = requests.length;
    await runAgentTurn({
      message: "Itinerario di prova", lang: "it", previousResponseId: null, signal: new AbortController().signal,
      callbacks: { onResponseId() {}, onText() {}, onCard() {}, onItinerary },
    });
    const [, options, opened] = requests.slice(before);
    const output = (req: Req) => JSON.parse((req.body.input as { output: string }[])[0].output);
    expect(output(options)).toEqual({ options: [{ id: published, title: "Giornata al mare per coppie", days: 1, duration_label: null, stops: ["Isola Bella"],
      total_price_eur: 6, total_price_incomplete: false, best_time: "Al mattino", difficulty: "easy",
      first_tip: "Visita la baia prima di pranzo." }] });
    expect(output(opened)).toEqual({ status: "not_found" });
    expect(onItinerary).not.toHaveBeenCalled();
  });
});

describe("expired conversations", () => {
  it("starts a fresh conversation instead of failing when OpenAI no longer knows the previous one", async () => {
    const { runAgentTurn } = await import("./run");
    const before = requests.length;
    const result = await runAgentTurn({
      message: "Parlami del Teatro Antico",
      lang: "it",
      previousResponseId: "resp_expired",
      signal: new AbortController().signal,
      callbacks: { onResponseId: () => {}, onText: () => {}, onCard: () => {} },
    });
    expect(result.text).toBe("Ecco a te: Teatro Antico di Taormina");
    const sent = requests.slice(before).map((r) => r.body.previous_response_id ?? null);
    // One rejected attempt (no pointless retries), then a fresh start.
    expect(sent).toEqual(["resp_expired", null, "resp_A"]);
  });
});

describe("autoTranslateActivity", () => {
  it("stores machine translations for every language and keeps empty fields empty", async () => {
    const { autoTranslateActivity, getTranslations } = await import("../admin/activities");
    await autoTranslateActivity(2);
    const t = await getTranslations(2);
    expect(Object.keys(t).sort()).toEqual(["de", "en", "es", "fr"]);
    expect(t.de?.name).toBe("EN Isola Bella");
    expect(t.de?.menu).toBeNull();
  });
});
