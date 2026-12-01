/**
 * End-to-end test of one chat turn: a fake OpenAI Responses API (real SSE
 * protocol) asks for a card, the real search finds it in the test database,
 * and the model then answers in streamed text.
 */
import http from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { ActivityCard } from "@/lib/types";

type Req = { body: Record<string, unknown> };
const requests: Req[] = [];
let server: http.Server;

function sse(res: http.ServerResponse, events: [string, unknown][]) {
  res.writeHead(200, { "Content-Type": "text/event-stream" });
  for (const [event, data] of events) res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  res.end();
}

beforeAll(async () => {
  process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
  server = http.createServer((req, res) => {
    let raw = "";
    req.on("data", (c) => (raw += c));
    req.on("end", () => {
      const body = JSON.parse(raw);
      requests.push({ body });

      if (body.text?.format?.type === "json_schema") {
        // Translation request: echo the keys with an English marker.
        const input = JSON.parse(body.input);
        const out = Object.fromEntries(Object.entries(input).map(([k, v]) => [k, v ? `EN ${v}` : ""]));
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ output: [{ type: "message", content: [{ type: "output_text", text: JSON.stringify(out) }] }] }));
        return;
      }

      if (body.previous_response_id === "resp_expired") {
        res.writeHead(400, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ error: { code: "previous_response_not_found" } }));
        return;
      }

      if (!body.previous_response_id) {
        // Turn 1: the model chooses a tool based on the request.
        const broad = body.input[0].content === "Dove mangiare stasera?";
        const id = broad ? "resp_suggest" : "resp_A";
        const call = broad
          ? { name: "suggest_places", arguments: JSON.stringify({ topic: "ristoranti", max: 1 }) }
          : { name: "open_activity_card", arguments: JSON.stringify({ query: "Teatro Antico" }) };
        sse(res, [
          ["response.created", { type: "response.created", response: { id } }],
          ["response.completed", {
            type: "response.completed",
            response: { id, output: [{ type: "function_call", call_id: "call_1", ...call }] },
          }],
        ]);
      } else {
        // Turn 2: after the tool result, it answers in text, in two chunks.
        const broad = body.previous_response_id === "resp_suggest";
        sse(res, [
          ["response.created", { type: "response.created", response: { id: "resp_B" } }],
          ["response.output_text.delta", { type: "response.output_text.delta", delta: broad ? "Per cena ti consiglio " : "Ecco a te: " }],
          ["response.output_text.delta", { type: "response.output_text.delta", delta: broad ? "_Ristorante Le Naumachie_." : "Teatro Antico di Taormina" }],
          ["response.completed", { type: "response.completed", response: { id: "resp_B", output: [{ type: "message" }] } }],
        ]);
      }
    });
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  process.env.OPENAI_BASE_URL = `http://127.0.0.1:${(server.address() as AddressInfo).port}/v1`;
  process.env.OPENAI_API_KEY = "test-key";
});

afterAll(() => server?.close());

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
    expect(JSON.parse(output.output)).toEqual({ status: "found", id: 1, name: "Teatro Antico di Taormina", category: "Siti storici" });
  });

  it("suggests a tappable venue for a broad request with no payments or cards in the tool output", async () => {
    const { runAgentTurn } = await import("./run");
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
      options: [{ id: 3, name: "Ristorante Le Naumachie", category: "Ristoranti", short_hint: "Cucina siciliana nel centro storico." }],
    });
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
