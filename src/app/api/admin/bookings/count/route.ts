import { requireAdminApi } from "@/server/auth/guard";
import { countPendingBookings } from "@/server/bookings/repository";

export async function GET() {
  const session = await requireAdminApi();
  if (session instanceof Response) return session;
  return Response.json({ count: await countPendingBookings() }, { headers: { "Cache-Control": "private, no-store" } });
}
