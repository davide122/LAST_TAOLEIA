import { STRINGS, isLang } from "@/lib/i18n";
import { textFingerprint } from "@/lib/hash";
import { CDN_CACHE, speakableText, synthesize, TtsError } from "@/server/tts";

export const runtime = "nodejs";

/**
 * The spoken greeting, per language. Identical for every visitor, so it is
 * generated once and then served by the CDN: no ElevenLabs cost per visit.
 * `v` is the fingerprint of the text: a new greeting gets a new URL.
 */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const lang = url.searchParams.get("lang");
  if (!isLang(lang)) return Response.json({ error: "bad_request" }, { status: 400 });

  const text = speakableText(STRINGS[lang].welcome);
  // Only the current version is cacheable; anything else would pin wrong audio to a URL.
  if (url.searchParams.get("v") !== textFingerprint(text)) {
    return Response.json({ error: "stale_version" }, { status: 409, headers: { "Cache-Control": "no-store" } });
  }
  try {
    return Response.json(await synthesize(text, lang), { headers: { "Cache-Control": CDN_CACHE } });
  } catch (err) {
    console.error("[tts/welcome]", err);
    return Response.json({ error: "tts_failed" }, { status: err instanceof TtsError ? err.status : 502, headers: { "Cache-Control": "no-store" } });
  }
}
