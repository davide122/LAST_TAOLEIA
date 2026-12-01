import { z } from "zod";
import { toLang } from "@/lib/i18n";
import { requestSubscription } from "@/server/newsletter";
import { clientIp, isSameOrigin, rateLimitGlobal } from "@/server/rate-limit";

export const runtime = "nodejs";

const Body = z.object({
  email: z.email().max(254),
  lang: z.string().optional(),
  // Honeypot: a hidden field real visitors never fill in.
  website: z.string().max(0).optional(),
});

export async function POST(req: Request) {
  if (!isSameOrigin(req)) return Response.json({ error: "forbidden" }, { status: 403 });
  if (!(await rateLimitGlobal(`newsletter:${clientIp(req)}`, { limit: 5, windowMs: 60 * 60_000 })).ok) {
    return Response.json({ error: "rate_limited" }, { status: 429 });
  }
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "invalid_email" }, { status: 400 });

  try {
    const result = await requestSubscription(parsed.data.email.toLowerCase().trim(), toLang(parsed.data.lang));
    return Response.json({ status: result });
  } catch (err) {
    console.error("[newsletter] subscribe failed", err);
    return Response.json({ error: "unavailable" }, { status: 503 });
  }
}
