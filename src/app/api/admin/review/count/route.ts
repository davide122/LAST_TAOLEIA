import { requireAdminApi } from "@/server/auth/guard";
import { countPendingReview } from "@/server/admin/review";

export async function GET() {
  const admin = await requireAdminApi("admin");
  if (admin instanceof Response) return admin;
  return Response.json({ count: await countPendingReview() }, { headers: { "Cache-Control": "private, no-store" } });
}
