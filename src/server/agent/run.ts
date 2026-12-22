import "server-only";
import { z } from "zod";
import type { Lang } from "@/lib/i18n";
import type { ActivityCard, VisitorItinerary } from "@/lib/types";
import { modelParams, openAiConfig } from "../env";
import { searchActivity, suggestPlaces } from "../activities/search";
import { getPublishedItinerary, suggestItineraries } from "../itineraries/public";
import { getReservableActivity } from "../bookings/repository";
import { buildInstructions } from "./prompt";
import { cardFacts } from "./intro";
import { recordOpenAi, type OpenAiUsage } from "../usage";
import { momentInTaormina } from "../context/now";
import { formatEventTime, periodWindow, PERIODS } from "../context/periods";
import { listUpcomingEvents } from "../events/public";

const TOOLS = [
  {
    type: "function",
    name: "open_activity_card",
    description:
      "Opens the card of one specific place in Taormina. The result reports whether it accepts Taoleia booking requests (reservable).",
    parameters: {
      type: "object",
      properties: {
        query: { type: "string", description: "The specific place name, preferably as written in the guide." },
      },
      required: ["query"],
      additionalProperties: false,
    },
    strict: true,
  },
  {
    type: "function",
    name: "suggest_places",
    description: "Finds places for a broad request without opening cards. Each suggestion includes a boolean reservable flag for Taoleia booking requests.",
    parameters: {
      type: "object",
      properties: {
        topic: { type: "string", description: "A brief category or keyword, such as ristoranti or beaches." },
        max: { type: "integer", enum: [1, 2, 3], description: "The maximum number of places to return." },
      },
      required: ["topic", "max"],
      additionalProperties: false,
    },
    strict: true,
  },
  {
    type: "function",
    name: "suggest_itinerary",
    description: "Finds up to two matching published itineraries. Use a short Italian topic including the number of days if known.",
    parameters: { type: "object", properties: { topic: { type: "string" } }, required: ["topic"], additionalProperties: false },
    strict: true,
  },
  {
    type: "function",
    name: "open_itinerary",
    description: "Shows a published itinerary by the ID returned from suggest_itinerary.",
    parameters: { type: "object", properties: { itinerary_id: { type: "integer" } }, required: ["itinerary_id"], additionalProperties: false },
    strict: true,
  },
  {
    type: "function",
    name: "suggest_events",
    description:
      "Lists published events in Taormina (concerts, festivals, shows, markets...) in a time window, in local time. Use it when the visitor asks what is on, tonight, this weekend, or about events.",
    parameters: {
      type: "object",
      properties: {
        period: { type: "string", enum: ["now", "tonight", "today", "tomorrow", "weekend", "next_7_days"] },
        category: { type: ["string", "null"], description: "Optional event category, e.g. musica, teatro, festival; null for all." },
      },
      required: ["period", "category"],
      additionalProperties: false,
    },
    strict: true,
  },
  {
    type: "function",
    name: "request_booking",
    description: "Checks whether a specific known activity accepts booking requests and offers its secure form. Do not collect visitor details in chat.",
    parameters: { type: "object", properties: { activity_id: { type: "integer" } }, required: ["activity_id"], additionalProperties: false },
    strict: true,
  },
];

const MAX_TOOL_ROUNDS = 3;
const CardArgs = z.object({ query: z.string() });
const SuggestArgs = z.object({ topic: z.string(), max: z.number().int().min(1).max(3) });

export type AgentCallbacks = {
  onResponseId: (id: string) => void;
  onText: (delta: string) => void;
  onCard: (card: ActivityCard) => void;
  onBooking?: (activity: { id: number; name: string }) => void;
  onSuggestions?: (options: { id: number; name: string }[]) => void;
  onItinerary?: (itinerary: VisitorItinerary) => void;
};

type FunctionCall = { type: "function_call"; name: string; call_id: string; arguments: string };
type ToolOutput = { type: "function_call_output"; call_id: string; output: string };

/**
 * Runs one user turn against the OpenAI Responses API, streaming text out
 * and executing tool calls until the model answers without tools.
 * Conversation memory lives on OpenAI's side via previous_response_id.
 */
export async function runAgentTurn(opts: {
  message: string;
  lang: Lang;
  previousResponseId: string | null;
  signal: AbortSignal;
  callbacks: AgentCallbacks;
  /** Where the turn comes from, for the cost report. */
  feature?: "chat" | "whatsapp";
}): Promise<{ responseId: string; text: string }> {
  const { apiKey, model, baseUrl } = openAiConfig();
  // Time of day and weather, so suggestions fit the moment.
  const instructions = buildInstructions(opts.lang, await momentInTaormina());

  let previousResponseId = opts.previousResponseId;
  let input: unknown[] = [{ role: "user", content: opts.message }];
  let fullText = "";
  let lastId = "";

  for (let round = 0; round <= MAX_TOOL_ROUNDS; round++) {
    const request = {
      baseUrl,
      apiKey,
      model,
      instructions,
      input,
      previousResponseId,
      signal: opts.signal,
      // Never let the model call tools forever: the last round must answer in text.
      allowTools: round < MAX_TOOL_ROUNDS,
      callbacks: opts.callbacks,
      feature: opts.feature ?? "chat",
    };
    let result: Awaited<ReturnType<typeof streamOnce>>;
    try {
      result = await streamOnce(request);
    } catch (err) {
      // OpenAI forgets stored conversations after a while (and ids from other
      // environments never existed). Rather than failing every message of the
      // session, start a fresh conversation for this turn.
      if (round === 0 && previousResponseId && err instanceof UpstreamError && err.status >= 400 && err.status < 500 && err.status !== 429) {
        console.warn("[agent] previous response unusable, starting a new conversation", err.status);
        previousResponseId = null;
        result = await streamOnce({ ...request, previousResponseId: null });
      } else {
        throw err;
      }
    }
    const { responseId, calls, text } = result;
    lastId = responseId;
    fullText += text;
    if (calls.length === 0) break;

    const outputs: ToolOutput[] = [];
    for (const call of calls) {
      outputs.push({
        type: "function_call_output",
        call_id: call.call_id,
        output: JSON.stringify(await executeTool(call, opts.lang, opts.callbacks)),
      });
    }
    previousResponseId = responseId;
    input = outputs;
  }

  return { responseId: lastId, text: fullText };
}

function itineraryToolDetails(itinerary: VisitorItinerary) {
  const clean = (text: string) => text
    .replace(/(?:https?:\/\/|www\.)\S+|\b[\w.-]+\.[a-z]{2,}(?:\/\S*)?/gi, "")
    .replace(/(?:\+?\d[ ()./-]*){7,}/g, "")
    .replace(/\s+/g, " ").trim();
  return {
    id: itinerary.id, title: clean(itinerary.title), days: itinerary.days,
    duration_label: itinerary.durationLabel ? clean(itinerary.durationLabel) : null,
    stops: itinerary.stops.map(({ title }) => clean(title)),
    total_price_eur: itinerary.totalPrice,
    total_price_incomplete: itinerary.stops.some(({ price }) => price == null),
    best_time: itinerary.bestTime ? clean(itinerary.bestTime) : null, difficulty: itinerary.difficulty,
    first_tip: itinerary.stops.flatMap(({ tip }) => tip ? [clean(tip)] : []).find(Boolean)?.slice(0, 400) ?? null,
  };
}

async function executeTool(call: FunctionCall, lang: Lang, callbacks: AgentCallbacks) {
  if (!TOOLS.some((tool) => tool.name === call.name)) return { status: "error", message: "unknown_tool" };
  let args: unknown;
  try {
    args = JSON.parse(call.arguments || "{}");
  } catch {
    return { status: "error", message: "bad_arguments" };
  }
  try {
    if (call.name === "request_booking") {
      const parsed = z.object({ activity_id: z.number().int().positive().max(2147483647) }).safeParse(args);
      if (!parsed.success) return { status: "error", message: "bad_arguments" };
      const activity = await getReservableActivity(parsed.data.activity_id, lang);
      if (activity) callbacks.onBooking?.(activity);
      return { reservable: Boolean(activity) };
    }
    if (call.name === "suggest_itinerary") {
      const parsed = z.object({ topic: z.string().trim().min(1).max(120) }).safeParse(args);
      if (!parsed.success) return { status: "error", message: "bad_arguments" };
      return { options: (await suggestItineraries(parsed.data.topic, lang)).map(itineraryToolDetails) };
    }
    if (call.name === "open_itinerary") {
      const parsed = z.object({ itinerary_id: z.number().int().positive().max(2147483647) }).safeParse(args);
      if (!parsed.success) return { status: "error", message: "bad_arguments" };
      const itinerary = await getPublishedItinerary(parsed.data.itinerary_id, lang);
      if (!itinerary) return { status: "not_found" };
      callbacks.onItinerary?.(itinerary);
      return { status: "found", ...itineraryToolDetails(itinerary) };
    }
    if (call.name === "suggest_events") {
      const parsed = z.object({ period: z.enum(PERIODS), category: z.string().trim().max(60).nullable() }).safeParse(args);
      if (!parsed.success) return { status: "error", message: "bad_arguments" };
      const { from, to } = periodWindow(parsed.data.period);
      const events = await listUpcomingEvents({ lang, from, to, category: parsed.data.category ?? undefined, limit: 4 });
      // What the model needs to speak about them; no URLs (the prompt forbids reading links aloud).
      return {
        events: events.map((e) => ({
          title: e.title,
          when: formatEventTime(e.starts_at, lang),
          venue: e.venue_name,
          category: e.category,
          price: e.price_label,
          place_id: e.activity_id,
          description: e.description?.slice(0, 200) ?? null, source: e.source_name,
        })),
      };
    }
    if (call.name === "suggest_places") {
      const parsed = SuggestArgs.safeParse(args);
      if (!parsed.success) return { status: "error", message: "bad_arguments" };
      const options = await suggestPlaces(parsed.data.topic, parsed.data.max, lang);
      callbacks.onSuggestions?.(options);
      return { options };
    }

    const parsed = CardArgs.safeParse(args);
    if (!parsed.success) return { status: "error", message: "bad_arguments" };
    const result = await searchActivity(parsed.data.query, lang);
    if (result.status === "found") {
      callbacks.onCard(result.card);
      // What opened, plus a few facts to say something specific about it (never contacts or links).
      return { status: "found", id: result.card.id, name: result.card.name, category: result.card.category,
        reservable: result.card.reservable, availability: result.card.availability, facts: cardFacts(result.card) };
    }
    if ("options" in result) callbacks.onSuggestions?.(result.options);
    return result;
  } catch (err) {
    console.error(`[agent] ${call.name} failed`, err);
    return { status: "error", message: "tool_failed" };
  }
}

async function streamOnce(opts: {
  baseUrl: string;
  apiKey: string;
  model: string;
  instructions: string;
  input: unknown[];
  previousResponseId: string | null;
  signal: AbortSignal;
  allowTools: boolean;
  callbacks: AgentCallbacks;
  feature: "chat" | "whatsapp";
}): Promise<{ responseId: string; calls: FunctionCall[]; text: string }> {
  const res = await fetchWithRetry(
    `${opts.baseUrl}/responses`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${opts.apiKey}` },
      body: JSON.stringify({
        model: opts.model,
        instructions: opts.instructions,
        input: opts.input,
        tools: TOOLS,
        tool_choice: opts.allowTools ? "auto" : "none",
        // gpt-4.x: temperature 0.5 (fewer invented details); newer models: minimal reasoning.
        ...modelParams(opts.model),
        // Same long prefix (tools + instructions) on every turn: a stable key keeps requests on
        // the servers that already hold it in cache, so the model starts answering sooner.
        prompt_cache_key: "taoleia-chat",
        stream: true,
        store: true,
        // Guards: a hard cap on reply length (replies are short by design), and very long
        // conversations drop their oldest turns instead of failing at the context limit.
        max_output_tokens: 400,
        truncation: "auto",
        ...(opts.previousResponseId ? { previous_response_id: opts.previousResponseId } : {}),
      }),
      signal: opts.signal,
    },
  );
  if (!res.body) throw new Error("OpenAI returned no body");

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let responseId = "";
  let text = "";
  let completed: { id: string; output?: { type: string }[]; usage?: OpenAiUsage } | null = null;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const blocks = buffer.split(/\r?\n\r?\n/);
    buffer = blocks.pop() ?? "";

    for (const block of blocks) {
      const data = block
        .split(/\r?\n/)
        .filter((l) => l.startsWith("data:"))
        .map((l) => l.slice(5).trim())
        .join("");
      if (!data || data === "[DONE]") continue;

      let event: { type?: string; delta?: unknown; response?: { id: string; output?: { type: string }[]; usage?: OpenAiUsage }; error?: { message?: string }; message?: string };
      try {
        event = JSON.parse(data);
      } catch {
        continue;
      }

      if (!responseId && event.response?.id) {
        responseId = event.response.id;
        opts.callbacks.onResponseId(responseId);
      }
      switch (event.type) {
        case "response.output_text.delta":
          if (typeof event.delta === "string") {
            text += event.delta;
            opts.callbacks.onText(event.delta);
          }
          break;
        case "response.completed":
          completed = event.response ?? null;
          break;
        case "response.failed":
        case "error":
          throw new Error(`OpenAI stream error: ${event.error?.message ?? event.message ?? "unknown"}`);
      }
    }
  }

  if (!completed) throw new Error("OpenAI stream ended without response.completed");
  recordOpenAi(opts.feature, opts.model, completed.usage);
  const calls = (completed.output ?? []).filter((o): o is FunctionCall => o.type === "function_call");
  return { responseId: completed.id || responseId, calls, text };
}

export class UpstreamError extends Error {
  constructor(readonly status: number, body: string) {
    super(`OpenAI HTTP ${status}: ${body.slice(0, 300)}`);
  }
}

/** Retries network errors, 429 and 5xx with backoff. Other 4xx fail at once: retrying cannot fix them. */
async function fetchWithRetry(url: string, init: RequestInit, attempts = 3): Promise<Response> {
  let lastError: unknown;
  for (let i = 0; i < attempts; i++) {
    let res: Response;
    try {
      res = await fetch(url, init);
    } catch (err) {
      if (init.signal?.aborted) throw err;
      lastError = err;
      await new Promise((r) => setTimeout(r, 500 * 2 ** i));
      continue;
    }
    if (res.ok) return res;
    lastError = new UpstreamError(res.status, await res.text().catch(() => ""));
    if (res.status !== 429 && res.status < 500) throw lastError;
    await new Promise((r) => setTimeout(r, 500 * 2 ** i));
  }
  throw lastError;
}
