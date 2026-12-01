"use server";

import { z } from "zod";
import { redeemOffer } from "@/server/partner/offers";
import { revalidatePath } from "next/cache";
import type { ActionState } from "@/features/admin/action-state";
import { EntityId } from "@/server/admin/validation";
import { emailVisitor } from "@/server/bookings/email";
import { BookingDecision } from "@/server/bookings/input";
import { decideBooking } from "@/server/bookings/repository";
import { requirePartnerAction } from "@/server/partner/guard";

export async function decideBookingAction(id: number, _prev: ActionState, form: FormData): Promise<ActionState> {
  const session = await requirePartnerAction();
  const bookingId = EntityId.safeParse(id);
  const decision = BookingDecision.safeParse(form.get("decision"));
  if (!bookingId.success || !decision.success) return { ok: false, message: "Scelta non valida." };
  const booking = await decideBooking(session, bookingId.data, decision.data);
  if (!booking) return { ok: false, message: "Richiesta non trovata o già gestita." };
  const sent = await emailVisitor(booking, decision.data);
  revalidatePath("/partner");
  revalidatePath("/admin/bookings");
  return sent
    ? { ok: true, message: "Risposta salvata ed email inviata." }
    : { ok: false, message: "Risposta salvata. Invio email non riuscito: contatta il visitatore." };
}

export async function redeemOfferAction(id: number, requestKey: string): Promise<ActionState> {
  const session = await requirePartnerAction();
  const args = z.tuple([EntityId, z.uuid()]).safeParse([id, requestKey]);
  if (!args.success || !await redeemOffer(session, ...args.data)) {
    return { ok: false, message: "Offerta non disponibile o limite di utilizzi raggiunto." };
  }
  revalidatePath("/partner");
  return { ok: true, message: "Utilizzo registrato." };
}
