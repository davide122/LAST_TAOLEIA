import { z } from "zod";
import { toLang } from "@/lib/i18n";
import { synthesize, TtsError } from "@/server/tts";
import { clientIp, isSameOrigin, rateLimitGlobal, RULES } from "@/server/rate-limit";

export const runtime = "nodejs";

const Body = z.object({
  text: z.string().trim().min(1).max(2500),
  lang: z.string().optional(),
});

/**
 * Speech for dynamic text (chat replies). Same-origin only and rate limited:
 * it spends paid credits. Fixed texts (welcome, audio guides) go through the
 * cached routes in ./welcome and ./guide instead.
 */
export async function POST(req: Request) {
  if (!isSameOrigin(req)) return Response.json({ error: "forbidden" }, { status: 403 });

  const limit = await rateLimitGlobal(`tts:${clientIp(req)}`, RULES.tts);
  if (!limit.ok) {
    return Response.json(
      { error: "rate_limited" },
      { status: 429, headers: { "Retry-After": String(limit.retryAfterSeconds) } },
    );
  }

  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "bad_request" }, { status: 400 });

  try {
    const speech = await synthesize(parsed.data.text, toLang(parsed.data.lang), req.signal);
    return Response.json(speech, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    console.error("[tts]", err);
    return Response.json({ error: "tts_failed" }, { status: err instanceof TtsError ? err.status : 502 });
  }
}
