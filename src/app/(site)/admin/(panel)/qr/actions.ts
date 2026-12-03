"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { italianValidation } from "@/server/admin/validation";
import { requireAdminAction } from "@/server/auth/guard";
import { createSource, SourceInput } from "@/server/admin/sources";
import { invalid, type ActionState } from "@/features/admin/action-state";

export async function createSourceAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const actor = await requireAdminAction();
  const parsed = SourceInput.safeParse(Object.fromEntries(form), italianValidation);
  if (!parsed.success) return invalid(parsed.error);
  let id: number | undefined;
  try {
    id = await createSource(parsed.data, actor);
  } catch (error) {
    console.error("[admin] create source", error);
    return { ok: false, message: "Impossibile creare la sorgente QR." };
  }
  if (!id) return { ok: false, fieldErrors: { slug: "Questo codice è già in uso." }, message: "Scegli un altro codice." };
  revalidatePath("/admin/qr");
  revalidatePath("/admin");
  redirect(`/admin/qr/${id}`);
}
