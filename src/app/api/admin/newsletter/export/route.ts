import { requireAdminApi } from "@/server/auth/guard";
import { listSubscribers } from "@/server/admin/people";

export const runtime = "nodejs";

/** CSV of confirmed subscribers, for import into a mailing tool. */
export async function GET() {
  const session = await requireAdminApi();
  if (session instanceof Response) return session;

  const rows = await listSubscribers({ verifiedOnly: true });
  const cell = (v: unknown) => {
    const s = String(v ?? "");
    // Quote, and neutralize spreadsheet formulas (CSV injection).
    return `"${(/^[=+\-@]/.test(s) ? `'${s}` : s).replace(/"/g, '""')}"`;
  };
  const csv = ["email,language,subscribed_at", ...rows.map((r) => [r.email, r.language, r.created_at].map(cell).join(","))].join("\n");
  const date = new Date().toISOString().slice(0, 10);
  return new Response(`﻿${csv}`, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="taoleia-newsletter-${date}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
