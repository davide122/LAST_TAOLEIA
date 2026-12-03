import { requireAdminApi } from "@/server/auth/guard";
import { countPendingBookings } from "@/server/bookings/repository";
import { scheduleBookingFollowups } from "@/server/bookings/followups";

export async function GET() {
  const session = await requireAdminApi();
  if (session instanceof Response) return session;
  scheduleBookingFollowups();
  return Response.json({ count: await countPendingBookings() }, { headers: { "Cache-Control": "private, no-store" } });
}
