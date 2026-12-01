import { isCronRequest } from "@/server/cron-auth";
import { runFeeds } from "@/server/feeds/ingest";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

/** Daily press review (see vercel.json). */
export async function GET(request: Request) {
  if (!isCronRequest(request)) return Response.json({ error: "unauthorized" }, { status: 401 });
  try {
    const result = await runFeeds();
    return Response.json(result, { status: result.failedBatches ? 503 : 200 });
  } catch (error) {
    console.error("[feeds] run failed", error);
    return Response.json({ error: "run_failed" }, { status: 503 });
  }
}
