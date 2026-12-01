import { LeadInput, notifyNewLead, saveLead } from "@/server/leads";
import { clientIp, isSameOrigin, rateLimitGlobal } from "@/server/rate-limit";

export const runtime = "nodejs";

/** A business asks to be contacted. Same-origin, rate limited, honeypot, explicit consent. */
export async function POST(req: Request) {
  if (!isSameOrigin(req)) return Response.json({ error: "forbidden" }, { status: 403 });
  if (!(await rateLimitGlobal(`leads:${clientIp(req)}`, { limit: 3, windowMs: 60 * 60_000 })).ok) {
    return Response.json({ error: "rate_limited" }, { status: 429 });
  }
  const body = await req.json().catch(() => null);
  if (body && typeof body === "object" && "website" in body && body.website) return Response.json({ ok: true });
  const parsed = LeadInput.safeParse(body);
  if (!parsed.success) return Response.json({ error: "invalid" }, { status: 400 });
  try {
    await saveLead(parsed.data);
  } catch (err) {
    console.error("[leads] save failed", err);
    return Response.json({ error: "unavailable" }, { status: 503 });
  }
  await notifyNewLead(parsed.data);
  return Response.json({ ok: true }, { status: 201 });
}
