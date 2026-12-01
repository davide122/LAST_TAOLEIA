import { isCronRequest } from "@/server/cron-auth";
import { runRetention } from "@/server/retention";

export const runtime = "nodejs";
export const maxDuration = 60;

/** Daily privacy retention (see /privacy and server/retention.ts). Vercel Cron only. */
export async function GET(req: Request) {
  if (!isCronRequest(req)) return Response.json({ error: "unauthorized" }, { status: 401 });
  try {
    const results = await runRetention();
    console.log("[cron/retention]", JSON.stringify(results));
    return Response.json({ ok: true, results });
  } catch (err) {
    console.error("[cron/retention] failed", err);
    return Response.json({ error: "failed" }, { status: 500 });
  }
}
