import "server-only";
import type { Lang } from "@/lib/i18n";
import { elevenLabsConfig } from "./env";
import { recordElevenLabs } from "./usage";

const TTS_MODEL = "eleven_flash_v2_5";

export type Alignment = {
  characters: string[];
  character_start_times_seconds: number[];
  character_end_times_seconds: number[];
};

export type Speech = { audio: string; alignment: Alignment | null };

export class TtsError extends Error {
  constructor(readonly status: 502 | 503, message: string) {
    super(message);
  }
}

/**
 * Text to speech with per-character timings (the lip-sync timeline).
 * ElevenLabs bills per character, so callers should cache whatever repeats.
 */
export async function synthesize(text: string, lang: Lang, signal?: AbortSignal): Promise<Speech> {
  let config;
  try {
    config = elevenLabsConfig(lang);
  } catch (err) {
    throw new TtsError(503, `TTS not configured: ${(err as Error).message}`);
  }

  const upstream = await fetch(
    `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(config.voiceId)}/with-timestamps?output_format=mp3_44100_128`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json", "xi-api-key": config.apiKey },
      body: JSON.stringify({
        text,
        model_id: TTS_MODEL,
        language_code: lang,
        voice_settings: { stability: 0.5, similarity_boost: 0.75, style: 0.3, use_speaker_boost: true },
      }),
      signal,
    },
  );
  if (!upstream.ok) {
    throw new TtsError(502, `ElevenLabs ${upstream.status}: ${(await upstream.text().catch(() => "")).slice(0, 300)}`);
  }
  const data = (await upstream.json()) as {
    audio_base64?: string;
    alignment?: Alignment | null;
    normalized_alignment?: Alignment | null;
  };
  if (!data.audio_base64) throw new TtsError(502, "ElevenLabs returned no audio");
  recordElevenLabs("voce", TTS_MODEL, text.length);
  // `alignment` follows our original text; the normalized one spells numbers out.
  return { audio: data.audio_base64, alignment: data.alignment ?? data.normalized_alignment ?? null };
}

/** Same text-cleaning the browser applies before speaking (keywords lose their underscores). */
export function speakableText(text: string): string {
  return text.replace(/_([^_\n]{1,60})_/g, "$1").replace(/[*#/]/g, " ").trim();
}

/** A year at the CDN: the URL changes whenever the text changes, so it never goes stale. */
export const CDN_CACHE = "public, max-age=86400, s-maxage=31536000, immutable";
