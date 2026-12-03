import { isCronRequest } from "@/server/cron-auth";
import { runBookingFollowups } from "@/server/bookings/followups";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET(request: Request) {
  if (!isCronRequest(request)) return Response.json({ error: "unauthorized" }, { status: 401 });
  try {
    const result = await runBookingFollowups();
    return Response.json(result, { status: result.failed || !result.mailConfigured ? 503 : 200 });
  } catch {
    console.error("[booking-followups] Run failed");
    return Response.json({ error: "run_failed" }, { status: 503 });
  }
}
