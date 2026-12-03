"use server";

import { revalidatePath } from "next/cache";
import { LANGUAGES } from "@/lib/i18n";
import { z } from "zod";
import { requireAdminAction } from "@/server/auth/guard";
import { deleteOffer, OfferInput, saveOffer } from "@/server/admin/offers";
import { EntityId, italianValidation } from "@/server/admin/validation";
import { invalid, type ActionState } from "@/features/admin/action-state";

export async function saveOfferAction(activityId: number, id: number | null, _prev: ActionState, form: FormData): Promise<ActionState> {
  const actor = await requireAdminAction();
  const ids = z.tuple([EntityId, EntityId.nullable()]).parse([activityId, id]);
  const translations = Object.fromEntries(LANGUAGES.filter((lang) => lang !== "it").flatMap((lang) => {
    const title = form.get(`translations.${lang}.title`) ?? "";
    const description = form.get(`translations.${lang}.description`) ?? "";
    return title || description ? [[lang, { title, description }]] : [];
  }));
  const parsed = OfferInput.safeParse({ ...Object.fromEntries(form), weekdays: form.getAll("weekdays"), translations }, italianValidation);
  if (!parsed.success) return invalid(parsed.error);
  try {
    if (!await saveOffer(...ids, parsed.data, actor)) {
      return { ok: false, message: "Offerta non disponibile o limite inferiore agli utilizzi già registrati." };
    }
  } catch (error) {
    console.error("[admin] save offer", error);
    return { ok: false, message: "Impossibile salvare l’offerta. Controlla il periodo di validità." };
  }
  revalidatePath(`/admin/activities/${activityId}`);
  revalidatePath("/partner");
  return { ok: true, message: "Offerta salvata." };
}

export async function deleteOfferAction(activityId: number, id: number): Promise<ActionState> {
  const actor = await requireAdminAction("admin");
  const ids = z.tuple([EntityId, EntityId]).parse([activityId, id]);
  await deleteOffer(...ids, actor);
  revalidatePath(`/admin/activities/${activityId}`);
  revalidatePath("/partner");
  return { ok: true, message: "Offerta eliminata." };
}
