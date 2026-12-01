import "server-only";
import type { Lang } from "@/lib/i18n";
import type { ActivityCard } from "@/lib/types";
import { openAiConfig } from "../env";
import { searchActivity, type SearchResult } from "../activities/search";
import { buildInstructions } from "./prompt";

const TOOLS = [
  {
    type: "function",
    name: "open_activity_card",
    description:
      "Opens the card of one specific place or business in Taormina from the That's Taormina database. Use only for a specific place, not for broad topics.",
    parameters: {
      type: "object",
      properties: {
        query: { type: "string", description: "Name or short keyword, one to six words." },
      },
      required: ["query"],
      additionalProperties: false,
    },
    strict: true,
  },
];

const MAX_TOOL_ROUNDS = 3;

export type AgentCallbacks = {
  onResponseId: (id: string) => void;
  onText: (delta: string) => void;
  onCard: (card: ActivityCard) => void;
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
}): Promise<{ responseId: string; text: string }> {
  const { apiKey, model, baseUrl } = openAiConfig();
  const instructions = buildInstructions(opts.lang);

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

async function executeTool(call: FunctionCall, lang: Lang, callbacks: AgentCallbacks) {
  if (call.name !== "open_activity_card") return { status: "error", message: "unknown_tool" };
  let args: { query?: unknown };
  try {
    args = JSON.parse(call.arguments || "{}");
  } catch {
    return { status: "error", message: "bad_arguments" };
  }
  try {
    const result: SearchResult = await searchActivity(String(args.query ?? ""), lang);
    if (result.status === "found") {
      callbacks.onCard(result.card);
      // The model only needs to know what opened, not the whole card.
      return { status: "found", id: result.card.id, name: result.card.name, category: result.card.category };
    }
    return result;
  } catch (err) {
    console.error("[agent] open_activity_card failed", err);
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
        stream: true,
        store: true,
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
  let completed: { id: string; output?: { type: string }[] } | null = null;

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

      let event: { type?: string; delta?: unknown; response?: { id: string; output?: { type: string }[] }; error?: { message?: string }; message?: string };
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
