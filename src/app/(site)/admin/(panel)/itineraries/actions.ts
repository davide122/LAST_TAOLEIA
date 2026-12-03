"use server";

import { refresh, revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { coordinatesFromMapsUrl } from "@/server/activities/coordinates";
import { EntityId, italianValidation } from "@/server/admin/validation";
import { requireAdminAction } from "@/server/auth/guard";
import { deleteItinerary, duplicateItinerary, ItineraryInput, saveItinerary } from "@/server/admin/itineraries";
import { invalid, type ActionState } from "@/features/admin/action-state";
import { scheduleItineraryTranslation } from "@/server/itineraries/translate";

export async function saveItineraryAction(id: number | null, _prev: ActionState, form: FormData): Promise<ActionState> {
  const actor = await requireAdminAction();
  let payload: unknown;
  try {
    payload = JSON.parse(String(form.get("payload") ?? ""));
  } catch {
    return { ok: false, message: "Dati del modulo non leggibili." };
  }
  const parsed = ItineraryInput.safeParse(payload, italianValidation);
  if (!parsed.success) return invalid(parsed.error);

  let savedId: number;
  try {
    savedId = await saveItinerary(EntityId.nullable().parse(id), parsed.data, actor);
  } catch (err) {
    console.error("[admin] saveItinerary", err);
    return { ok: false, message: "Salvataggio non riuscito." };
  }
  // English, French, Spanish and German follow by themselves, after the response.
  if (parsed.data.published) scheduleItineraryTranslation(savedId, undefined, { force: true });
  revalidatePath("/admin/itineraries");
  if (id === null) redirect(`/admin/itineraries/${savedId}`);
  refresh();
  return { ok: true, message: "Itinerario salvato." };
}

export async function deleteItineraryAction(id: number): Promise<void> {
  const actor = await requireAdminAction("admin");
  await deleteItinerary(EntityId.parse(id), actor);
  revalidatePath("/admin/itineraries");
  redirect("/admin/itineraries");
}

export async function duplicateItineraryAction(id: number): Promise<ActionState> {
  const actor = await requireAdminAction();
  let copy: number;
  try {
    copy = await duplicateItinerary(EntityId.parse(id), actor);
  } catch (error) {
    console.error("[admin] duplicateItinerary", error);
    return { ok: false, message: "Duplicazione non riuscita." };
  }
  revalidatePath("/admin/itineraries");
  redirect(`/admin/itineraries/${copy}`);
}

export async function resolveItineraryCoordinates(value: string) {
  await requireAdminAction();
  if (typeof value !== "string" || value.length > 2048) return null;
  try {
    const url = new URL(value);
    const short = url.hostname === "maps.app.goo.gl" || (url.hostname === "goo.gl" && url.pathname.startsWith("/maps/"));
    if (!short || url.protocol !== "https:" || url.port || url.username || url.password) return null;
    return await coordinatesFromMapsUrl(url.href);
  } catch {
    return null;
  }
}
