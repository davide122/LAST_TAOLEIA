"use server";

import { deleteAvailability, saveAvailability } from "@/server/availability/actions";
import { z } from "zod";
import { PartnerOfferInput } from "@/server/admin/offers";
import { changePartnerOffer, createPartnerOffer, PartnerOfferDecision, redeemOffer } from "@/server/partner/offers";
import { revalidatePath } from "next/cache";
import { invalid, type ActionState } from "@/features/admin/action-state";
import { EntityId, italianValidation } from "@/server/admin/validation";
import { respondToBooking } from "@/server/bookings/decision";
import { BookingDecision } from "@/server/bookings/input";
import { requirePartnerAction } from "@/server/partner/guard";

export async function decideBookingAction(id: number, _prev: ActionState, form: FormData): Promise<ActionState> {
  const session = await requirePartnerAction();
  const bookingId = EntityId.safeParse(id);
  const decision = BookingDecision.safeParse(form.get("decision"));
  if (!bookingId.success || !decision.success) return { ok: false, message: "Scelta non valida." };
  const result = await respondToBooking({ via: "partner", session }, bookingId.data, { decision: decision.data });
  if (!result) return { ok: false, message: "Richiesta non trovata o già gestita." };
  return result.sent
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

export async function savePartnerAvailabilityAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const actor = await requirePartnerAction();
  return saveAvailability(actor, actor.activityId, form);
}

export async function removePartnerAvailabilityAction(id: number): Promise<ActionState> {
  const actor = await requirePartnerAction();
  return deleteAvailability(actor, actor.activityId, id);
}

export async function createPartnerOfferAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const actor = await requirePartnerAction();
  const input = PartnerOfferInput.safeParse({ ...Object.fromEntries(form), weekdays: form.getAll("weekdays") }, italianValidation);
  if (!input.success) return invalid(input.error);
  try {
    const offer = await createPartnerOffer(actor, input.data);
    if (!offer) return { ok: false, message: "Questo codice è già in uso.", fieldErrors: { code: "Scegli un altro codice." } };
    revalidatePartnerOffers(actor.activityId);
    return { ok: true, message: `Offerta inviata per approvazione. Codice ${offer.code}.` };
  } catch (error) {
    console.error("[partner] create offer", error);
    return { ok: false, message: "Impossibile creare l’offerta. Controlla il periodo di validità." };
  }
}

export async function changePartnerOfferAction(id: number, decision: z.infer<typeof PartnerOfferDecision>): Promise<ActionState> {
  const actor = await requirePartnerAction();
  const args = z.tuple([EntityId, PartnerOfferDecision]).safeParse([id, decision]);
  if (!args.success || !await changePartnerOffer(actor, ...args.data)) {
    return { ok: false, message: "Offerta non disponibile per questa modifica." };
  }
  revalidatePartnerOffers(actor.activityId);
  const messages = { pause: "Offerta in pausa.", resume: "Offerta riattivata.", end: "Offerta terminata." };
  return { ok: true, message: messages[decision] };
}

function revalidatePartnerOffers(activityId: number) {
  revalidatePath("/partner");
  revalidatePath(`/admin/activities/${activityId}`);
  revalidatePath("/admin/review");
}
