import { z } from "zod";
import { toLang } from "@/lib/i18n";
import { elevenLabsConfig } from "@/server/env";
import { clientIp, isSameOrigin, rateLimit, RULES } from "@/server/rate-limit";

export const runtime = "nodejs";

const Body = z.object({
  text: z.string().trim().min(1).max(2500),
  lang: z.string().optional(),
});

/** Text-to-speech proxy for ElevenLabs. Same-origin only and rate limited: it spends paid credits. */
export async function POST(req: Request) {
  if (!isSameOrigin(req)) return Response.json({ error: "forbidden" }, { status: 403 });

  const limit = rateLimit(`tts:${clientIp(req)}`, RULES.tts);
  if (!limit.ok) {
    return Response.json(
      { error: "rate_limited" },
      { status: 429, headers: { "Retry-After": String(limit.retryAfterSeconds) } },
    );
  }

  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "bad_request" }, { status: 400 });

  const lang = toLang(parsed.data.lang);
  let config;
  try {
    config = elevenLabsConfig(lang);
  } catch (err) {
    console.error("[tts] not configured", err);
    return Response.json({ error: "tts_unavailable" }, { status: 503 });
  }

  const upstream = await fetch(
    // "with-timestamps" returns the audio plus when each character is spoken: the lip-sync timeline.
    `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(config.voiceId)}/with-timestamps?output_format=mp3_44100_128`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json", "xi-api-key": config.apiKey },
      body: JSON.stringify({
        text: parsed.data.text,
        model_id: "eleven_flash_v2_5",
        language_code: lang,
        voice_settings: { stability: 0.5, similarity_boost: 0.75, style: 0.8, use_speaker_boost: true },
      }),
      signal: req.signal,
    },
  );

  if (!upstream.ok) {
    console.error("[tts] ElevenLabs error", upstream.status, (await upstream.text().catch(() => "")).slice(0, 300));
    return Response.json({ error: "tts_failed" }, { status: 502 });
  }

  const data = (await upstream.json()) as {
    audio_base64?: string;
    alignment?: Alignment | null;
    normalized_alignment?: Alignment | null;
  };
  if (!data.audio_base64) return Response.json({ error: "tts_failed" }, { status: 502 });

  // `alignment` follows our original text; the normalized one spells numbers out.
  return Response.json(
    { audio: data.audio_base64, alignment: data.alignment ?? data.normalized_alignment ?? null },
    { headers: { "Cache-Control": "no-store" } },
  );
}

type Alignment = {
  characters: string[];
  character_start_times_seconds: number[];
  character_end_times_seconds: number[];
};
