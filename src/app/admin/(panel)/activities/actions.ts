"use server";

import { refresh, revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { isLang, LANGUAGES } from "@/lib/i18n";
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

export async function saveActivityAction(id: number | null, _prev: ActionState, form: FormData): Promise<ActionState> {
  await requireAdminAction();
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
    savedId = await saveActivity(id, parsed.data);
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
  await requireAdminAction();
  try {
    const { updated, failed } = await backfillCoordinates();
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
  await requireAdminAction();
  await deleteActivity(id);
  revalidatePath("/admin/activities");
  redirect("/admin/activities?deleted=1");
}

export async function saveTranslationAction(activityId: number, _prev: ActionState, form: FormData): Promise<ActionState> {
  await requireAdminAction();
  const lang = form.get("lang");
  if (!isLang(lang) || lang === "it") return { ok: false, message: "Lingua non valida." };
  const fields = Object.fromEntries(
    TRANSLATED_FIELDS.map((f) => [f, String(form.get(f) ?? "").slice(0, 20_000)]),
  ) as Record<(typeof TRANSLATED_FIELDS)[number], string>;
  try {
    await saveTranslation(activityId, lang, fields);
  } catch (err) {
    console.error("[admin] saveTranslation", err);
    return { ok: false, message: "Salvataggio non riuscito." };
  }
  refresh();
  return { ok: true, message: "Traduzione salvata." };
}

export async function autoTranslateAction(activityId: number, _prev: ActionState): Promise<ActionState> {
  await requireAdminAction();
  try {
    await autoTranslateActivity(activityId, LANGUAGES.filter((l) => l !== "it"));
  } catch (err) {
    console.error("[admin] autoTranslate", err);
    return { ok: false, message: "Traduzione automatica non riuscita. Controlla la chiave OpenAI e riprova." };
  }
  refresh();
  return { ok: true, message: "Tradotta in inglese, francese, spagnolo e tedesco. Rileggi prima di pubblicare." };
}
