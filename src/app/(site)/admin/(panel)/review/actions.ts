"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { ActionState } from "@/features/admin/action-state";
import { requireAdminAction } from "@/server/auth/guard";
import { AuditId, publishArchivedDraft, ReviewError, restoreActivityText, reviewChanges, verifyPendingPayment } from "@/server/admin/review";
import { EntityId } from "@/server/admin/validation";

export async function reviewEntryAction(id: string, decision: "approve" | "undo"): Promise<ActionState> {
  const admin = await requireAdminAction("admin");
  const parsed = z.tuple([AuditId, z.enum(["approve", "undo"])]).safeParse([id, decision]);
  if (!parsed.success) return { ok: false, message: "Modifica non valida." };
  return runReview(async () => {
    const count = await reviewChanges(admin, [parsed.data[0]], parsed.data[1]);
    return count ? (decision === "approve" ? "Controllo completato." : "Modifica annullata.") : "Modifica già controllata.";
  });
}

export async function bulkApproveAction(ids: string[]): Promise<ActionState> {
  const admin = await requireAdminAction("admin");
  const parsed = z.array(AuditId).min(1).max(25).safeParse(ids);
  if (!parsed.success) return { ok: false, message: "Selezione non valida." };
  return runReview(async () => {
    const count = await reviewChanges(admin, parsed.data, "approve", true);
    return count === 1 ? "Una modifica approvata." : `${count} modifiche approvate.`;
  });
}

export async function restoreActivityTextAction(activityId: number, entryId: string): Promise<ActionState> {
  const admin = await requireAdminAction("admin");
  const parsed = z.tuple([EntityId, AuditId]).safeParse([activityId, entryId]);
  if (!parsed.success) return { ok: false, message: "Versione non valida." };
  return runReview(async () => {
    await restoreActivityText(admin, ...parsed.data);
    return "Campi ripristinati.";
  });
}

export async function verifyPaymentAction(activityId: number, paymentId: number): Promise<ActionState> {
  const admin = await requireAdminAction("admin");
  const parsed = z.tuple([EntityId, EntityId]).safeParse([activityId, paymentId]);
  if (!parsed.success) return { ok: false, message: "Pagamento non valido." };
  return runReview(async () => await verifyPendingPayment(admin, ...parsed.data)
    ? "Pagamento verificato." : "Pagamento già verificato.");
}

export async function publishArchivedDraftAction(activityId: number): Promise<ActionState> {
  const admin = await requireAdminAction("admin");
  const parsed = EntityId.safeParse(activityId);
  if (!parsed.success) return { ok: false, message: "Attività non valida." };
  return runReview(async () => await publishArchivedDraft(admin, parsed.data)
    ? "Attività pubblicata." : "La bozza è già pubblicata o non è disponibile.");
}

async function runReview(change: () => Promise<string>): Promise<ActionState> {
  try {
    const message = await change();
    revalidatePath("/admin", "layout");
    revalidatePath("/partner");
    return { ok: true, message };
  } catch (error) {
    if (error instanceof ReviewError) return { ok: false, message: error.message };
    console.error("[admin] review", error);
    return { ok: false, message: "Operazione non riuscita. Riprova." };
  }
}
