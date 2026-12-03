"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { invalid, type ActionState } from "@/features/admin/action-state";
import { requireAdminAction } from "@/server/auth/guard";
import { deleteEvent, duplicateEvent, EventInput, saveEvent, setEventPublished, translateEvent } from "@/server/admin/events";
import { EntityId, italianValidation } from "@/server/admin/validation";

export async function saveEventAction(id: number | null, _prev: ActionState, form: FormData): Promise<ActionState> {
  const actor = await requireAdminAction();
  const parsed = EventInput.safeParse(Object.fromEntries(form), italianValidation);
  if (!parsed.success) return invalid(parsed.error);
  try {
    const saved = await saveEvent(EntityId.nullable().parse(id), parsed.data, actor);
    if (!saved) return { ok: false, message: "Evento non trovato." };
    revalidatePath("/admin/events");
    if (id !== null) return { ok: true, message: "Evento aggiornato." };
    id = saved;
  } catch (error) {
    if (isActivityMissing(error)) return { ok: false, message: "L’attività selezionata non è più disponibile." };
    console.error("[admin] save event", error);
    return { ok: false, message: "Salvataggio dell’evento non riuscito." };
  }
  redirect(`/admin/events/${id}`);
}

export async function publishEventAction(id: number, published: boolean): Promise<ActionState> {
  const actor = await requireAdminAction();
  const args = z.tuple([EntityId, z.boolean()]).parse([id, published]);
  if (!await setEventPublished(...args, actor)) return { ok: false, message: "Evento non trovato." };
  revalidatePath("/admin/events");
  revalidatePath(`/admin/events/${id}`);
  return { ok: true, message: published ? "Evento pubblicato." : "Evento riportato in bozza." };
}

export async function duplicateEventAction(id: number): Promise<ActionState> {
  const actor = await requireAdminAction();
  const copy = await duplicateEvent(EntityId.parse(id), actor);
  if (!copy) return { ok: false, message: "Evento non trovato." };
  revalidatePath("/admin/events");
  redirect(`/admin/events/${copy}`);
}

export async function deleteEventAction(id: number) {
  const actor = await requireAdminAction("admin");
  await deleteEvent(EntityId.parse(id), actor);
  revalidatePath("/admin/events");
  redirect("/admin/events");
}

export async function translateEventAction(id: number): Promise<ActionState> {
  const actor = await requireAdminAction();
  try {
    if (!await translateEvent(EntityId.parse(id), actor)) {
      return { ok: false, message: "L’evento è stato modificato o rimosso. Ricarica la pagina." };
    }
  } catch (error) {
    console.error("[admin] translate event", error);
    return { ok: false, message: "Traduzione automatica non riuscita. Riprova." };
  }
  revalidatePath(`/admin/events/${id}`);
  return { ok: true, message: "Titolo e descrizione tradotti in inglese, francese, spagnolo e tedesco." };
}

function isActivityMissing(error: unknown) {
  return typeof error === "object" && error !== null && "code" in error && error.code === "23503";
}
