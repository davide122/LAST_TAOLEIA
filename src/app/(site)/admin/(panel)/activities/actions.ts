"use server";

import { applyPlaceKinds } from "@/server/admin/classification";
import { z } from "zod";
import { refresh, revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { isCommercialPlace } from "@/lib/place-kinds";
import { LANGUAGES } from "@/lib/i18n";
import { CategoryName, EntityId, italianValidation } from "@/server/admin/validation";
import { requireAdminAction } from "@/server/auth/guard";
import {
  ActivityInput,
  ActivityPaymentError,
  autoTranslateActivity,
  backfillCoordinates,
  deleteActivity,
  duplicateActivity,
  changeActivityCategory,
  saveActivity,
  saveTranslation,
  TRANSLATED_FIELDS,
} from "@/server/admin/activities";
import { invalid, type ActionState } from "@/features/admin/action-state";
import { PublishError, setActivityPublished } from "@/server/admin/publishing";
import { addActivityPayment, deleteActivityPayment, CreationPaymentInput, PaymentInput, PaymentReferenceId, updateActivityPayment } from "@/server/admin/sponsorship";

export async function saveActivityAction(id: number | null, _prev: ActionState, form: FormData): Promise<ActionState> {
  const actor = await requireAdminAction();
  return saveActivityFromForm(actor, id, form);
}

export async function createActivityFromLeadAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const actor = await requireAdminAction("admin");
  return saveActivityFromForm(actor, null, form, true);
}

async function saveActivityFromForm(actor: Awaited<ReturnType<typeof requireAdminAction>>, id: number | null, form: FormData, fromLead = false): Promise<ActionState> {
  let payload: unknown;
  try {
    payload = JSON.parse(String(form.get("payload") ?? ""));
  } catch {
    return { ok: false, message: "Dati del modulo non leggibili." };
  }
  const parsed = ActivityInput.safeParse(payload, italianValidation);
  if (!parsed.success) return invalid(parsed.error);

  if (fromLead && !isCommercialPlace(parsed.data.kind, parsed.data.attributes)) {
    return { ok: false, fieldErrors: { kind: "Scegli un tipo di attività commerciale." }, message: "Scegli un tipo commerciale per questa richiesta." };
  }

  const payment = form.has("amount") ? CreationPaymentInput.safeParse(Object.fromEntries(form), italianValidation) : undefined;
  if (payment && !payment.success) return invalid(payment.error);

  let savedId: number;
  try {
    savedId = await saveActivity(EntityId.nullable().parse(id), parsed.data, actor, payment?.data);
  } catch (err) {
    if (err instanceof ActivityPaymentError) return { ok: false, message: err.message };
    if (err instanceof Error && err.message === "invalid_upload") {
      return { ok: false, message: "Non è stato possibile verificare le foto caricate. Controlla formato e dimensioni (massimo 10 MB)." };
    }
    console.error("[admin] saveActivity", err);
    return { ok: false, message: "Salvataggio non riuscito. Riprova." };
  }
  revalidatePath("/admin/activities");
  if (id === null) redirect(`/admin/activities/${savedId}?created=1`);
  refresh();
  return { ok: true, message: "Modifiche salvate." };
}

export async function deleteActivityAction(id: number): Promise<void> {
  const actor = await requireAdminAction("admin");
  await deleteActivity(EntityId.parse(id), actor);
  revalidatePath("/admin/activities");
  revalidatePath("/admin", "layout");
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

export async function updatePaymentAction(activityId: number, paymentId: number, _prev: ActionState, form: FormData): Promise<ActionState> {
  const actor = await requireAdminAction("admin");
  if (!PaymentReferenceId.safeParse(activityId).success || !PaymentReferenceId.safeParse(paymentId).success) {
    return { ok: false, message: "Pagamento non valido." };
  }
  const parsed = PaymentInput.safeParse(Object.fromEntries(form));
  if (!parsed.success) return invalid(parsed.error);
  try {
    if (!await updateActivityPayment(activityId, paymentId, parsed.data, actor)) return { ok: false, message: "Pagamento non disponibile per la modifica." };
  } catch (error) {
    console.error("[admin] updateActivityPayment", error);
    return { ok: false, message: "Modifica non riuscita. Riprova." };
  }
  revalidateSponsorship(activityId);
  return { ok: true, message: "Pagamento aggiornato." };
}

export async function deletePaymentAction(activityId: number, paymentId: number): Promise<void> {
  const actor = await requireAdminAction("admin");
  if (!PaymentReferenceId.safeParse(activityId).success || !PaymentReferenceId.safeParse(paymentId).success) {
    throw new Error("Pagamento non valido.");
  }
  await deleteActivityPayment(activityId, paymentId, actor);
  revalidateSponsorship(activityId);
  revalidatePath("/admin", "layout");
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
  const fields = z.object({
    name: z.string().max(255),
    description: z.string().max(20_000),
    menu: z.string().max(20_000),
    prices: z.string().max(20_000),
    audio_guide_text: z.string().max(20_000),
  }).safeParse(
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

export async function duplicateActivityAction(id: number, _prev: ActionState = {}, form?: FormData): Promise<ActionState> {
  const actor = await requireAdminAction();
  const payment = form?.has("amount") ? CreationPaymentInput.safeParse(Object.fromEntries(form), italianValidation) : undefined;
  if (payment && !payment.success) return invalid(payment.error);
  let copy: number;
  try {
    copy = await duplicateActivity(EntityId.parse(id), actor, payment?.data);
  } catch (error) {
    if (error instanceof ActivityPaymentError) return { ok: false, message: error.message };
    throw error;
  }
  revalidatePath("/admin/activities");
  redirect(`/admin/activities/${copy}?duplicated=1`);
}

const Selection = z.array(EntityId).min(1).max(50).transform((ids) => [...new Set(ids)]);

export async function changeActivityCategoryAction(ids: number[], category: string): Promise<ActionState> {
  const actor = await requireAdminAction();
  const selection = Selection.safeParse(ids);
  const target = CategoryName.safeParse(category);
  if (!selection.success || !target.success) return { ok: false, message: "Seleziona le attività e indica una categoria valida." };
  try {
    const count = await changeActivityCategory(selection.data, target.data, actor);
    return { ok: true, message: `${count} attività aggiornate.` };
  } catch (err) {
    console.error("[admin] bulk category", err);
    return { ok: false, message: "Impossibile cambiare categoria. Riprova." };
  }
}

export async function resolveActivityPositionAction(id: number): Promise<ActionState> {
  const actor = await requireAdminAction();
  try {
    const { updated, failed } = await backfillCoordinates(actor, [EntityId.parse(id)]);
    return updated ? { ok: true, message: "Posizione aggiornata." } : {
      ok: false, message: failed.length ? "Coordinate non trovate nel link Maps." : "Posizione già presente o link Maps mancante.",
    };
  } catch (err) {
    console.error("[admin] resolve position", err);
    return { ok: false, message: "Impossibile recuperare la posizione." };
  }
}

export async function bulkTranslateActivityAction(id: number, language: string): Promise<ActionState> {
  const actor = await requireAdminAction();
  try {
    const lang = z.enum(["en", "fr", "es", "de"]).parse(language);
    await autoTranslateActivity(EntityId.parse(id), [lang], actor);
    return { ok: true };
  } catch (err) {
    console.error("[admin] bulk translation", err);
    return { ok: false, message: "Traduzione non riuscita." };
  }
}

export async function classifyActivitiesAction(version: string): Promise<ActionState> {
  const actor = await requireAdminAction("admin");
  const parsed = z.string().regex(/^[a-f0-9]{64}$/).safeParse(version);
  if (!parsed.success) return { ok: false, message: "Anteprima non valida." };
  let count: number | null;
  try {
    count = await applyPlaceKinds(actor, parsed.data);
  } catch (error) {
    console.error("[admin] classify activities", error);
    return { ok: false, message: "Impossibile applicare la classificazione." };
  }
  revalidatePath("/admin/activities");
  if (count === null) return { ok: false, message: "Le attività sono cambiate. Verifica la nuova anteprima prima di confermare." };
  redirect(`/admin/activities?classificate=${count}`);
}

/** Publish a complete card, or take it out of the guide. Administrators only. */
export async function setActivityPublishedAction(id: number, published: boolean): Promise<ActionState> {
  const actor = await requireAdminAction();
  if (actor.role !== "admin") return { ok: false, message: "Solo un amministratore può pubblicare o ritirare una scheda." };
  try {
    await setActivityPublished(actor, EntityId.parse(id), published === true);
  } catch (err) {
    if (err instanceof PublishError) return { ok: false, message: err.message };
    console.error("[admin] publish", err);
    return { ok: false, message: "Operazione non riuscita. Riprova." };
  }
  revalidatePath("/admin/activities");
  revalidatePath(`/admin/activities/${id}`);
  return { ok: true, message: published ? "Scheda pubblicata: ora è visibile nella guida e Taoleia la usa." : "Scheda ritirata: non è più visibile e Taoleia non la usa." };
}
