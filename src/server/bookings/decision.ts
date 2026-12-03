import "server-only";
import { revalidatePath } from "next/cache";
import { emailVisitor } from "./email";
import type { BookingResponse } from "./input";
import { decideBooking, type DecisionActor } from "./repository";

export async function respondToBooking(actor: DecisionActor, bookingId: number, response: BookingResponse) {
  const booking = await decideBooking(actor, bookingId, response);
  if (!booking) return null;
  const sent = await emailVisitor(booking, response.decision);
  revalidatePath("/partner");
  revalidatePath("/admin/bookings");
  return { sent };
}
