import { isCronRequest } from "@/server/cron-auth";
import { previousMonthForRun, sendMonthlyPartnerReports } from "@/server/partner/monthly-reports";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

export async function GET(request: Request) {
  if (!isCronRequest(request)) return Response.json({ error: "unauthorized" }, { status: 401 });
  const now = new Date();
  const period = previousMonthForRun(now);
  if (!period) return Response.json({ skipped: "outside_schedule" });
  try {
    const result = await sendMonthlyPartnerReports(period, now);
    return Response.json(result, { status: result.configured && result.failed === 0 && result.uncertain === 0 ? 200 : 503 });
  } catch {
    console.error("[partner-reports] report run failed");
    return Response.json({ error: "run_failed" }, { status: 503 });
  }
}
