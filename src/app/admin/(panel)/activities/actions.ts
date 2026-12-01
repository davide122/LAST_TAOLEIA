"use server";

import { z } from "zod";
import { refresh, revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { LANGUAGES } from "@/lib/i18n";
import { EntityId } from "@/server/admin/validation";
import { requireAdminAction } from "@/server/auth/guard";
import {
  ActivityInput,
  autoTranslateActivity,
  backfillCoordinates,
  deleteActivity,
  saveActivity,
  saveTranslation,
  TRANSLATED_FIELDS,
} from "@/server/admin/activities";
import { invalid, type ActionState } from "@/features/admin/action-state";
import { addActivityPayment, deleteActivityPayment, PaymentInput, PaymentReferenceId } from "@/server/admin/sponsorship";

export async function saveActivityAction(id: number | null, _prev: ActionState, form: FormData): Promise<ActionState> {
  const actor = await requireAdminAction();
  let payload: unknown;
  try {
    payload = JSON.parse(String(form.get("payload") ?? ""));
  } catch {
    return { ok: false, message: "Dati del modulo non leggibili." };
  }
  const parsed = ActivityInput.safeParse(payload);
  if (!parsed.success) return invalid(parsed.error);

  let savedId: number;
  try {
    savedId = await saveActivity(EntityId.nullable().parse(id), parsed.data, actor);
  } catch (err) {
    console.error("[admin] saveActivity", err);
    return { ok: false, message: "Salvataggio non riuscito. Riprova." };
  }
  revalidatePath("/admin/activities");
  if (id === null) redirect(`/admin/activities/${savedId}?created=1`);
  refresh();
  return { ok: true, message: "Modifiche salvate." };
}

export async function backfillCoordinatesAction(_prev: ActionState): Promise<ActionState> {
  const actor = await requireAdminAction();
  try {
    const { updated, failed } = await backfillCoordinates(actor);
    revalidatePath("/admin/activities");
    refresh();
    if (updated === 0 && failed.length === 0) return { ok: true, message: "Tutte le attività con un link Maps sono già sulla mappa." };
    return {
      ok: failed.length === 0,
      message:
        `${updated} posizioni aggiornate.` +
        (failed.length ? ` Non riuscite (controlla il link Maps): ${failed.join(", ")}.` : ""),
    };
  } catch (err) {
    console.error("[admin] backfillCoordinates", err);
    return { ok: false, message: "Aggiornamento non riuscito. Riprova." };
  }
}

export async function deleteActivityAction(id: number): Promise<void> {
  const actor = await requireAdminAction("admin");
  await deleteActivity(EntityId.parse(id), actor);
  revalidatePath("/admin/activities");
  revalidatePath("/admin");
  redirect("/admin/activities?deleted=1");
}

export async function addPaymentAction(activityId: number, _prev: ActionState, form: FormData): Promise<ActionState> {
  const admin = await requireAdminAction("admin");
  if (!PaymentReferenceId.safeParse(activityId).success) return { ok: false, message: "Attività non valida." };
  const parsed = PaymentInput.safeParse(Object.fromEntries(form));
  if (!parsed.success) return invalid(parsed.error);
  try {
    await addActivityPayment(activityId, admin.userId, parsed.data, admin);
  } catch (err) {
    console.error("[admin] addActivityPayment", err);
    return { ok: false, message: "Registrazione non riuscita. Riprova." };
  }
  revalidateSponsorship(activityId);
  return { ok: true, message: "Pagamento registrato." };
}

export async function deletePaymentAction(activityId: number, paymentId: number): Promise<void> {
  const actor = await requireAdminAction("admin");
  if (!PaymentReferenceId.safeParse(activityId).success || !PaymentReferenceId.safeParse(paymentId).success) {
    throw new Error("Pagamento non valido.");
  }
  await deleteActivityPayment(activityId, paymentId, actor);
  revalidateSponsorship(activityId);
}

function revalidateSponsorship(activityId: number): void {
  revalidatePath(`/admin/activities/${activityId}`);
  revalidatePath("/admin/activities");
  revalidatePath("/admin");
}

export async function saveTranslationAction(activityId: number, _prev: ActionState, form: FormData): Promise<ActionState> {
  const actor = await requireAdminAction();
  const lang = z.enum(["en", "fr", "es", "de"]).safeParse(form.get("lang"));
  if (!lang.success) return { ok: false, message: "Lingua non valida." };
  const fields = z.record(z.enum(TRANSLATED_FIELDS), z.string().max(20_000)).safeParse(
    Object.fromEntries(TRANSLATED_FIELDS.map((f) => [f, form.get(f) ?? ""])),
  );
  if (!fields.success) return invalid(fields.error);
  try {
    await saveTranslation(EntityId.parse(activityId), lang.data, fields.data, actor);
  } catch (err) {
    console.error("[admin] saveTranslation", err);
    return { ok: false, message: "Salvataggio non riuscito." };
  }
  refresh();
  return { ok: true, message: "Traduzione salvata." };
}

export async function autoTranslateAction(activityId: number, _prev: ActionState): Promise<ActionState> {
  const actor = await requireAdminAction();
  try {
    await autoTranslateActivity(EntityId.parse(activityId), LANGUAGES.filter((l) => l !== "it"), actor);
  } catch (err) {
    console.error("[admin] autoTranslate", err);
    return { ok: false, message: "Traduzione automatica non riuscita. Controlla la chiave OpenAI e riprova." };
  }
  refresh();
  return { ok: true, message: "Tradotta in inglese, francese, spagnolo e tedesco. Rileggi prima di pubblicare." };
}
