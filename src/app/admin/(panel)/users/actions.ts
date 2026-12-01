"use server";

import { refresh } from "next/cache";
import { requireAdminAction } from "@/server/auth/guard";
import { changePassword, createAdmin, deleteAdmin, NewAdmin, PasswordSchema } from "@/server/admin/people";
import { invalid, type ActionState } from "@/features/admin/action-state";

export async function createAdminAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  await requireAdminAction();
  const parsed = NewAdmin.safeParse(Object.fromEntries(form));
  if (!parsed.success) return invalid(parsed.error);
  const result = await createAdmin(parsed.data);
  if (result === "exists") return { ok: false, message: "Esiste già un amministratore con questa email." };
  refresh();
  return { ok: true, message: `${parsed.data.email} può ora accedere al backoffice.` };
}

export async function deleteAdminAction(id: number): Promise<void> {
  const session = await requireAdminAction();
  await deleteAdmin(id, session.userId);
  refresh();
}

export async function changePasswordAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const session = await requireAdminAction();
  const next = PasswordSchema.safeParse(form.get("next"));
  if (!next.success) return invalid(next.error);
  if (form.get("next") !== form.get("confirm")) return { ok: false, message: "Le due password non coincidono." };
  const result = await changePassword(session.userId, String(form.get("current") ?? ""), next.data);
  if (result === "wrong") return { ok: false, message: "La password attuale non è corretta." };
  return { ok: true, message: "Password aggiornata." };
}
