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
    `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(config.voiceId)}/stream?output_format=mp3_44100_128`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json", "xi-api-key": config.apiKey, Accept: "audio/mpeg" },
      body: JSON.stringify({
        text: parsed.data.text,
        model_id: "eleven_flash_v2_5",
        language_code: lang,
        voice_settings: { stability: 0.5, similarity_boost: 0.75, style: 0.8, use_speaker_boost: true },
      }),
      signal: req.signal,
    },
  );

  if (!upstream.ok || !upstream.body) {
    console.error("[tts] ElevenLabs error", upstream.status, (await upstream.text().catch(() => "")).slice(0, 300));
    return Response.json({ error: "tts_failed" }, { status: 502 });
  }

  return new Response(upstream.body, {
    headers: { "Content-Type": "audio/mpeg", "Cache-Control": "no-store" },
  });
}
