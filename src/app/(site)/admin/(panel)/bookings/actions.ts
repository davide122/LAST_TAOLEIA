"use server";

import type { ActionState } from "@/features/admin/action-state";
import { EntityId } from "@/server/admin/validation";
import { requireAdminAction } from "@/server/auth/guard";
import { respondToBooking } from "@/server/bookings/decision";
import { BookingDecision } from "@/server/bookings/input";

export async function decideAdminBookingAction(id: number, decision: BookingDecision): Promise<ActionState> {
  const session = await requireAdminAction();
  const bookingId = EntityId.safeParse(id);
  const response = BookingDecision.safeParse(decision);
  if (!bookingId.success || !response.success) return { ok: false, message: "Scelta non valida." };

  const result = await respondToBooking({ via: "backoffice", session }, bookingId.data, { decision: response.data });
  if (!result) return { ok: false, message: "Richiesta non trovata o già gestita." };
  return result.sent
    ? { ok: true, message: "Risposta salvata ed email inviata." }
    : { ok: false, message: "Risposta salvata. Contatta il visitatore direttamente." };
}
