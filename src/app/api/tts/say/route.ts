import { isLang } from "@/lib/i18n";
import { clientIp, rateLimitGlobal, RULES } from "@/server/rate-limit";
import { synthesize, TtsError } from "@/server/tts";

export const runtime = "nodejs";

// Repeated sentences ("Ecco a te: Teatro Antico di Taormina") are identical for
// every visitor: the CDN keeps them for a month, so each is paid for once.
const SENTENCE_CACHE = "public, max-age=86400, s-maxage=2592000, stale-while-revalidate=86400";

/**
 * Speech for one sentence, as a cacheable GET. Only cache misses reach this
 * code, and those are rate limited and accepted only from our own pages.
 */
export async function GET(req: Request) {
  // Browsers always send Sec-Fetch-Site; other sites' pages cannot spend our credits.
  const site = req.headers.get("sec-fetch-site");
  if (site && site !== "same-origin") return Response.json({ error: "forbidden" }, { status: 403 });

  const url = new URL(req.url);
  const lang = url.searchParams.get("lang");
  const text = (url.searchParams.get("text") ?? "").trim();
  if (!isLang(lang) || !text || text.length > 600) {
    return Response.json({ error: "bad_request" }, { status: 400 });
  }

  const limit = await rateLimitGlobal(`tts:${clientIp(req)}`, RULES.tts);
  if (!limit.ok) {
    return Response.json(
      { error: "rate_limited" },
      { status: 429, headers: { "Retry-After": String(limit.retryAfterSeconds), "Cache-Control": "no-store" } },
    );
  }

  try {
    return Response.json(await synthesize(text, lang, req.signal), { headers: { "Cache-Control": SENTENCE_CACHE } });
  } catch (err) {
    console.error("[tts/say]", err);
    return Response.json(
      { error: "tts_failed" },
      { status: err instanceof TtsError ? err.status : 502, headers: { "Cache-Control": "no-store" } },
    );
  }
}
