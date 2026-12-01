"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { ActionState } from "@/features/admin/action-state";
import { EntityId } from "@/server/admin/validation";
import { requireAdminAction } from "@/server/auth/guard";
import { createPartnerAccount, PartnerAccountInput, resetPartnerPassword, setPartnerDisabled } from "@/server/partner/accounts";

type PartnerActionState = ActionState & { password?: string };

export async function createPartnerAction(activityId: number, _prev: PartnerActionState, form: FormData): Promise<PartnerActionState> {
  const actor = await requireAdminAction("admin");
  const parsed = PartnerAccountInput.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { ok: false, message: "Inserisci nome e indirizzo email validi." };
  const id = EntityId.parse(activityId);
  const password = await createPartnerAccount(id, parsed.data, actor);
  if (!password) return { ok: false, message: "Questa email è già associata a un account partner." };
  revalidatePath(`/admin/activities/${id}`);
  return { ok: true, password };
}

export async function resetPartnerAction(activityId: number, userId: number, _prev: PartnerActionState): Promise<PartnerActionState> {
  const actor = await requireAdminAction("admin");
  const id = EntityId.parse(activityId);
  const password = await resetPartnerPassword(id, EntityId.parse(userId), actor);
  if (!password) return { ok: false, message: "Account partner non trovato." };
  revalidatePath(`/admin/activities/${id}`);
  return { ok: true, password };
}

export async function setPartnerDisabledAction(activityId: number, userId: number, disabled: boolean): Promise<ActionState> {
  const actor = await requireAdminAction("admin");
  const id = EntityId.parse(activityId);
  const done = await setPartnerDisabled(id, EntityId.parse(userId), z.boolean().parse(disabled), actor);
  if (!done) return { ok: false, message: "Account partner non trovato." };
  revalidatePath(`/admin/activities/${id}`);
  return { ok: true };
}
