import { isCronRequest } from "@/server/cron-auth";
import { runRetention } from "@/server/retention";
import { runBookingFollowups } from "@/server/bookings/followups";

export const runtime = "nodejs";
export const maxDuration = 60;

/** Daily privacy retention (see /privacy and server/retention.ts) and booking follow-ups. Vercel Cron only. */
export async function GET(req: Request) {
  if (!isCronRequest(req)) return Response.json({ error: "unauthorized" }, { status: 401 });
  try {
    const results = await runRetention();
    console.log("[cron/retention]", JSON.stringify(results));
    // No cron of its own on this Vercel plan: booking follow-ups also get a nightly run here.
    const followups = await runBookingFollowups().catch(() => null);
    return Response.json({ ok: true, results, followups });
  } catch (err) {
    console.error("[cron/retention] failed", err);
    return Response.json({ error: "failed" }, { status: 500 });
  }
}
