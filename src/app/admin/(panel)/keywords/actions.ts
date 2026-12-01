"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { requireAdminAction } from "@/server/auth/guard";
import { addKeywords, autoTranslateCategory, deleteKeyword, renameCategory } from "@/server/admin/keywords";
import type { ActionState } from "@/features/admin/action-state";

const Category = z.string().trim().min(2, "Categoria troppo corta").max(255);

export async function addKeywordsAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  await requireAdminAction();
  const category = Category.safeParse(form.get("category"));
  if (!category.success) return { ok: false, message: category.error.issues[0]!.message };
  const words = String(form.get("keywords") ?? "").split(/[,\n]/);
  try {
    const added = await addKeywords(category.data, words);
    refresh();
    return { ok: true, message: added ? `${added} parole chiave aggiunte a "${category.data}".` : "Nessuna parola nuova da aggiungere." };
  } catch (err) {
    console.error("[admin] addKeywords", err);
    return { ok: false, message: "Salvataggio non riuscito." };
  }
}

export async function deleteKeywordAction(id: number): Promise<void> {
  await requireAdminAction();
  await deleteKeyword(id);
  refresh();
}

export async function renameCategoryAction(from: string, _prev: ActionState, form: FormData): Promise<ActionState> {
  await requireAdminAction();
  const to = Category.safeParse(form.get("name"));
  if (!to.success) return { ok: false, message: to.error.issues[0]!.message };
  if (to.data === from) return {};
  await renameCategory(from, to.data);
  refresh();
  return { ok: true, message: "Categoria rinominata anche nelle attività." };
}

export async function translateCategoryAction(category: string): Promise<void> {
  await requireAdminAction();
  try {
    await autoTranslateCategory(category);
  } catch (err) {
    console.error("[admin] translateCategory", err);
  }
  refresh();
}
