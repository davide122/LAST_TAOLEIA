import { respondToBooking } from "@/server/bookings/decision";
import { BookingResponse } from "@/server/bookings/input";
import { verifyBookingLink } from "@/server/bookings/token";
import { isSameOrigin } from "@/server/rate-limit";

export const maxDuration = 30;

export async function POST(request: Request, { params }: RouteContext<"/prenotazioni/[token]/rispondi">) {
  if (!isSameOrigin(request)) return new Response(null, { status: 403 });
  const { token } = await params;
  const link = verifyBookingLink(token);
  const headers = { "Cache-Control": "private, no-store", "Referrer-Policy": "strict-origin" };
  if (!link) return new Response(null, { status: 404, headers });
  const redirect = (query = "") => new Response(null, {
    status: 303, headers: { ...headers, Location: `/prenotazioni/${token}${query}` },
  });

  const form = await request.formData().catch(() => null);
  const response = BookingResponse.safeParse({
    decision: link.decision,
    message: form?.get("message") ?? undefined,
    alternativeTime: form?.get("alternativeTime") ?? undefined,
  });
  if (!form || !response.success) return redirect("?esito=dati");

  try {
    const result = await respondToBooking({ via: "email", expiry: link.expiry }, link.id, response.data);
    return redirect(result && !result.sent ? "?esito=invio" : "");
  } catch {
    console.error("[bookings] Decision failed");
    return new Response("Non è stato possibile elaborare la risposta. Riprova.", { status: 503, headers });
  }
}
