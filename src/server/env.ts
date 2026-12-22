import "server-only";
import { z } from "zod";

/**
 * Environment is validated lazily, per feature, so a missing TTS key does not
 * break the admin panel and vice versa. Each getter throws a clear error.
 */

const nonEmpty = z.string().trim().min(1);

function read<T extends z.ZodType>(name: string, schema: T, value: unknown): z.infer<T> {
  const parsed = schema.safeParse(value);
  if (!parsed.success) {
    throw new Error(`Missing or invalid environment variable: ${name}`);
  }
  return parsed.data;
}

export function databaseUrl(): string {
  return read("DATABASE_URL", nonEmpty, process.env.DATABASE_URL);
}

/** Accepts the legacy JWT_SECRET name so existing deployments keep working. */
export function authSecret(): Uint8Array {
  const value = process.env.AUTH_SECRET ?? process.env.JWT_SECRET;
  const secret = read("AUTH_SECRET", z.string().min(32, "AUTH_SECRET must be at least 32 characters"), value);
  return new TextEncoder().encode(secret);
}

/**
 * Sampling parameters per model family. gpt-4.x takes a temperature; newer models
 * reason before answering, which we keep at the minimum for a spoken, fast reply.
 */
export function modelParams(model: string): Record<string, unknown> {
  if (/^gpt-4/.test(model)) return { temperature: 0.5 };
  const effort = process.env.OPENAI_REASONING_EFFORT?.trim() || (/sol|astra|pro/.test(model) ? "low" : "none");
  const verbosity = process.env.OPENAI_VERBOSITY?.trim() || "medium";
  return { reasoning: { effort }, text: { verbosity } };
}

export function openAiConfig() {
  return {
    apiKey: read("OPENAI_API_KEY", nonEmpty, process.env.OPENAI_API_KEY),
    model: process.env.OPENAI_MODEL?.trim() || "gpt-4.1-mini",
    baseUrl: (process.env.OPENAI_BASE_URL?.trim() || "https://api.openai.com/v1").replace(/\/+$/, ""),
  };
}

export function elevenLabsConfig(lang: string) {
  const fallback = process.env.ELEVENLABS_VOICE_ID;
  const perLang: Record<string, string | undefined> = {
    en: process.env.ELEVENLABS_VOICE_ID_EN,
    fr: process.env.ELEVENLABS_VOICE_ID_FR,
    es: process.env.ELEVENLABS_VOICE_ID_ES,
    de: process.env.ELEVENLABS_VOICE_ID_DE,
  };
  return {
    apiKey: read("ELEVENLABS_API_KEY", nonEmpty, process.env.ELEVENLABS_API_KEY),
    voiceId: read("ELEVENLABS_VOICE_ID", nonEmpty, perLang[lang] || fallback),
  };
}
