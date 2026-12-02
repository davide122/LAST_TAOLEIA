import "server-only";
import { revalidatePath } from "next/cache";
import { invalid, type ActionState } from "@/features/admin/action-state";
import { EntityId, italianValidation } from "../admin/validation";
import type { AuditActor } from "../admin/audit";
import { ClosureInput, removeClosure, saveClosure } from "./repository";

export async function saveAvailability(actor: AuditActor, activityId: number, form: FormData): Promise<ActionState> {
  const activity = EntityId.safeParse(activityId);
  if (!activity.success) return { ok: false, message: "Attività non valida." };
  const input = ClosureInput.safeParse({ ...Object.fromEntries(form), weekdays: form.getAll("weekdays") }, italianValidation);
  if (!input.success) return invalid(input.error);
  try {
    if (!await saveClosure(actor, activity.data, input.data)) return { ok: false, message: "Attività non disponibile." };
    revalidateAvailability(activity.data);
    return { ok: true, message: "Disponibilità aggiornata." };
  } catch (error) {
    console.error("[availability] save", error);
    return { ok: false, message: "Impossibile salvare la disponibilità. Riprova." };
  }
}

export async function deleteAvailability(actor: AuditActor, activityId: number, id: number): Promise<ActionState> {
  if (!EntityId.safeParse(activityId).success || !EntityId.safeParse(id).success) return { ok: false, message: "Limitazione non valida." };
  try {
    if (!await removeClosure(actor, activityId, id)) return { ok: false, message: "Limitazione non disponibile." };
    revalidateAvailability(activityId);
    return { ok: true, message: "Limitazione rimossa." };
  } catch (error) {
    console.error("[availability] delete", error);
    return { ok: false, message: "Impossibile rimuovere la limitazione. Riprova." };
  }
}

function revalidateAvailability(activityId: number) {
  revalidatePath("/partner");
  revalidatePath(`/admin/activities/${activityId}`);
  revalidatePath("/admin/review");
}
