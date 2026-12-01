"use server";

import { refresh } from "next/cache";
import { EntityId } from "@/server/admin/validation";
import { z } from "zod";
import { requireAdminAction, StaffRole } from "@/server/auth/guard";
import { changeStaffRole, changePassword, createAdmin, deleteAdmin, NewAdmin, PasswordSchema } from "@/server/admin/people";
import { invalid, type ActionState } from "@/features/admin/action-state";

export async function createAdminAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const session = await requireAdminAction("admin");
  const parsed = NewAdmin.safeParse(Object.fromEntries(form));
  if (!parsed.success) return invalid(parsed.error);
  const result = await createAdmin(parsed.data, session);
  if (result === "exists") return { ok: false, message: "Esiste già un amministratore con questa email." };
  refresh();
  return { ok: true, message: `${parsed.data.email} può ora accedere al backoffice.` };
}

export async function deleteAdminAction(id: number): Promise<void> {
  const session = await requireAdminAction("admin");
  await deleteAdmin(EntityId.parse(id), session.userId, session);
  refresh();
}

export async function changePasswordAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const session = await requireAdminAction("admin");
  const next = PasswordSchema.safeParse(form.get("next"));
  if (!next.success) return invalid(next.error);
  if (form.get("next") !== form.get("confirm")) return { ok: false, message: "Le due password non coincidono." };
  const current = z.string().max(200).safeParse(form.get("current"));
  if (!current.success) return { ok: false, message: "Password attuale non valida." };
  const result = await changePassword(session.userId, current.data, next.data, session);
  if (result === "wrong") return { ok: false, message: "La password attuale non è corretta." };
  return { ok: true, message: "Password aggiornata." };
}

export async function changeStaffRoleAction(id: number, form: FormData): Promise<void> {
  const session = await requireAdminAction("admin");
  await changeStaffRole(EntityId.parse(id), StaffRole.parse(form.get("role")), session);
  refresh();
}
