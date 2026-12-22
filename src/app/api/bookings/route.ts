import { z } from "zod";
import { BOOKING_RESTRICTIONS } from "@/lib/i18n";
import { EntityId } from "@/server/admin/validation";
import { BookingDate, BookingInput } from "@/server/bookings/input";
import { createBooking, getBookingAvailability, getBookingInfo } from "@/server/bookings/repository";
import { emailBookingReceived } from "@/server/bookings/email";
import { scheduleBookingFollowups } from "@/server/bookings/followups";
import { clientIp, isSameOrigin, rateLimit, RULES } from "@/server/rate-limit";

export const maxDuration = 30;

const MAX_BODY_BYTES = 16_384;

async function readJson(req: Request): Promise<unknown> {
  const reader = req.body?.getReader();
  if (!reader) return null;
  const decoder = new TextDecoder();
  let total = 0;
  let json = "";
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) return JSON.parse(json + decoder.decode());
      total += value.byteLength;
      if (total > MAX_BODY_BYTES) {
        await reader.cancel();
        return null;
      }
      json += decoder.decode(value, { stream: true });
    }
  } catch {
    return null;
  } finally {
    reader.releaseLock();
  }
}

export async function GET(req: Request) {
  const params = new URL(req.url).searchParams;
  if (!params.has("date")) {
    // Venue phone and booking rules, shown on the form before anything is sent.
    const id = z.coerce.number().pipe(EntityId).safeParse(params.get("activityId"));
    const info = id.success ? await getBookingInfo(id.data) : null;
    return info ? Response.json(info, { headers: { "Cache-Control": "public, max-age=60, s-maxage=300" } })
      : Response.json({ error: "unavailable" }, { status: 404, headers: { "Cache-Control": "no-store" } });
  }
  const input = z.object({ activityId: z.coerce.number().pipe(EntityId), date: BookingDate })
    .safeParse(Object.fromEntries(params));
  const headers = { "Cache-Control": "no-store" };
  if (!input.success) return Response.json({ error: "invalid" }, { status: 400, headers });
  const result = await getBookingAvailability(input.data.activityId, input.data.date);
  return result ? Response.json({ status: result.status }, { headers })
    : Response.json({ error: "unavailable" }, { status: 404, headers });
}

export async function POST(req: Request) {
  scheduleBookingFollowups();
  const origin = req.headers.get("origin");
  const protocol = req.headers.get("x-forwarded-proto") ?? new URL(req.url).protocol.slice(0, -1);
  if (!isSameOrigin(req) || new URL(origin!).protocol !== `${protocol}:`) return Response.json({ error: "forbidden" }, { status: 403 });
  const body: unknown = await readJson(req);
  const ip = clientIp(req);
  // Per visitor e-mail (5 requests in 15 minutes) and a looser ceiling per IP (shared Wi-Fi).
  const email = body && typeof body === "object" && "email" in body && typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const perVisitor = rateLimit(`bookings:${ip}:${email}`, { limit: 5, windowMs: 15 * 60_000 });
  const limit = perVisitor.ok ? rateLimit(`bookings-ip:${ip}`, RULES.bookingsPerIp) : perVisitor;
  if (!limit.ok) {
    return Response.json({ error: "rate_limited" }, { status: 429, headers: { "Retry-After": String(limit.retryAfterSeconds) } });
  }
  if (body && typeof body === "object" && "website" in body && body.website) {
    return Response.json({ ok: true }, { status: 201 });
  }
  const input = BookingInput.safeParse(body);
  if (!input.success) return Response.json({ error: "invalid" }, { status: 400 });

  try {
    const result = await createBooking(input.data);
    if (result.status === "unavailable") return Response.json({ error: "unavailable" }, { status: 404 });
    if (result.status === "replay") return Response.json({ ok: true });
    if (result.status !== "created") {
      return Response.json({
        error: result.status, message: BOOKING_RESTRICTIONS[input.data.language][result.status],
      }, { status: 409 });
    }
    const emailDelivered = await emailBookingReceived(result.booking, result.recipient);
    return Response.json({ ok: true, emailDelivered }, { status: 201 });
  } catch {
    console.error("[bookings] Request failed");
    return Response.json({ error: "failed" }, { status: 503 });
  }
}
