"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAdminAction } from "@/server/auth/guard";
import { setPartnerLabels } from "@/server/settings";
import type { ActionState } from "@/features/admin/action-state";

export async function setPartnerLabelAction(show: boolean): Promise<ActionState> {
  await requireAdminAction("admin");
  const parsed = z.boolean().safeParse(show);
  if (!parsed.success) return { ok: false, message: "Impostazione non valida." };
  try {
    await setPartnerLabels(parsed.data);
  } catch (error) {
    console.error("[admin] partner label", error);
    return { ok: false, message: "Impossibile salvare l’impostazione." };
  }
  revalidatePath("/admin/settings");
  return { ok: true, message: "Impostazione salvata." };
}
