"use server";

import { refresh, revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAdminAction } from "@/server/auth/guard";
import { deleteItinerary, ItineraryInput, saveItinerary } from "@/server/admin/itineraries";
import { invalid, type ActionState } from "@/features/admin/action-state";

export async function saveItineraryAction(id: number | null, _prev: ActionState, form: FormData): Promise<ActionState> {
  await requireAdminAction();
  let payload: unknown;
  try {
    payload = JSON.parse(String(form.get("payload") ?? ""));
  } catch {
    return { ok: false, message: "Dati del modulo non leggibili." };
  }
  const parsed = ItineraryInput.safeParse(payload);
  if (!parsed.success) return invalid(parsed.error);

  let savedId: number;
  try {
    savedId = await saveItinerary(id, parsed.data);
  } catch (err) {
    console.error("[admin] saveItinerary", err);
    return { ok: false, message: "Salvataggio non riuscito." };
  }
  revalidatePath("/admin/itineraries");
  if (id === null) redirect(`/admin/itineraries/${savedId}`);
  refresh();
  return { ok: true, message: "Itinerario salvato." };
}

export async function deleteItineraryAction(id: number): Promise<void> {
  await requireAdminAction();
  await deleteItinerary(id);
  revalidatePath("/admin/itineraries");
  redirect("/admin/itineraries");
}
