import "server-only";
import { after } from "next/server";
import { elevenLabsCredits, openAiCostUsd } from "@/lib/ai-prices";
import { query } from "./db";

/**
 * Records what each paid AI call consumed, for the "Costi AI" page.
 * Never slows down or breaks the visitor's request: the write happens after
 * the response when possible, and any failure is only logged.
 */

export type UsageFeature = "chat" | "whatsapp" | "scheda" | "traduzioni" | "rassegna" | "voce" | "outreach";

/** The `usage` object of an OpenAI Responses API reply. */
export type OpenAiUsage = {
  input_tokens?: number;
  output_tokens?: number;
  input_tokens_details?: { cached_tokens?: number };
} | null | undefined;

function save(sql: string, params: unknown[]) {
  const write = query(sql, params).catch((err) => console.error("[usage] not recorded", (err as Error).message));
  try {
    after(() => write);
  } catch {
    // Outside a request (scripts, tests): the promise still settles on its own.
  }
}

export function recordOpenAi(feature: UsageFeature, model: string, usage: OpenAiUsage) {
  if (!usage) return;
  const tokens = {
    input: usage.input_tokens ?? 0,
    cached: usage.input_tokens_details?.cached_tokens ?? 0,
    output: usage.output_tokens ?? 0,
  };
  if (!tokens.input && !tokens.output) return;
  save(
    `INSERT INTO ai_usage (provider, feature, model, input_tokens, cached_tokens, output_tokens, cost_usd)
     VALUES ('openai', $1, $2, $3, $4, $5, $6)`,
    [feature, model, tokens.input, tokens.cached, tokens.output, openAiCostUsd(model, tokens)],
  );
}

export function recordElevenLabs(feature: UsageFeature, model: string, characters: number) {
  if (characters <= 0) return;
  save(
    `INSERT INTO ai_usage (provider, feature, model, characters, credits) VALUES ('elevenlabs', $1, $2, $3, $4)`,
    [feature, model, characters, elevenLabsCredits(model, characters)],
  );
}
