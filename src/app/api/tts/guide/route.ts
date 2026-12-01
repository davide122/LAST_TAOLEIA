import { isLang } from "@/lib/i18n";
import { textFingerprint } from "@/lib/hash";
import { getActivityCardById } from "@/server/activities/repository";
import { CDN_CACHE, speakableText, synthesize, TtsError } from "@/server/tts";

export const runtime = "nodejs";

/**
 * The audio guide of one activity in one language. Same text for every
 * visitor, so it is generated once and then served by the CDN.
 * `v` must be the fingerprint of the current guide text: when staff edit the
 * guide, the card carries a new fingerprint, hence a new URL and fresh audio.
 */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const lang = url.searchParams.get("lang");
  const id = Number(url.searchParams.get("id"));
  if (!isLang(lang) || !Number.isInteger(id) || id <= 0) {
    return Response.json({ error: "bad_request" }, { status: 400 });
  }

  const card = await getActivityCardById(id, lang).catch(() => null);
  const text = card?.audioGuideText ? speakableText(card.audioGuideText).slice(0, 2500) : "";
  if (!text) return Response.json({ error: "not_found" }, { status: 404, headers: { "Cache-Control": "no-store" } });
  if (url.searchParams.get("v") !== textFingerprint(text)) {
    return Response.json({ error: "stale_version" }, { status: 409, headers: { "Cache-Control": "no-store" } });
  }

  try {
    return Response.json(await synthesize(text, lang), { headers: { "Cache-Control": CDN_CACHE } });
  } catch (err) {
    console.error("[tts/guide]", err);
    return Response.json({ error: "tts_failed" }, { status: err instanceof TtsError ? err.status : 502, headers: { "Cache-Control": "no-store" } });
  }
}
