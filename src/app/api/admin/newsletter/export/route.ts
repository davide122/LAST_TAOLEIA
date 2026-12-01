import { requireAdminApi } from "@/server/auth/guard";
import { csvDownload } from "@/server/admin/csv";
import { listSubscribers } from "@/server/admin/people";

export const runtime = "nodejs";

/** CSV of confirmed subscribers, for import into a mailing tool. */
export async function GET() {
  const session = await requireAdminApi();
  if (session instanceof Response) return session;
  const rows = await listSubscribers({ verifiedOnly: true });
  const date = new Date().toISOString().slice(0, 10);
  return csvDownload(`taoleia-newsletter-${date}.csv`, [
    ["email", "language", "subscribed_at"],
    ...rows.map((row) => [row.email, row.language, row.created_at]),
  ]);
}
