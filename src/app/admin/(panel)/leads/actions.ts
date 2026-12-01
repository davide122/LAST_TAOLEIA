"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireAdminAction } from "@/server/auth/guard";
import { LeadUpdate, updateLead } from "@/server/admin/leads";
import { EntityId, italianValidation } from "@/server/admin/validation";
import { invalid, type ActionState } from "@/features/admin/action-state";

export async function updateLeadAction(id: number, values: unknown): Promise<ActionState> {
  await requireAdminAction("admin");
  const parsed = LeadUpdate.safeParse(values, italianValidation);
  if (!parsed.success) return invalid(parsed.error);
  if (!await updateLead(EntityId.parse(id), parsed.data)) return { ok: false, message: "Richiesta non trovata." };
  revalidatePath("/admin", "layout");
  if (parsed.data.status === "won") redirect(`/admin/leads?status=won&acquisita=${id}`);
  return { ok: true, message: "Richiesta aggiornata." };
}

export async function saveLeadNotesAction(id: number, _prev: ActionState, form: FormData): Promise<ActionState> {
  await requireAdminAction("admin");
  const parsed = LeadUpdate.safeParse({ notes: form.get("notes") }, italianValidation);
  if (!parsed.success) return invalid(parsed.error);
  if (!await updateLead(EntityId.parse(id), parsed.data)) return { ok: false, message: "Richiesta non trovata." };
  revalidatePath("/admin/leads");
  return { ok: true, message: "Note salvate." };
}
