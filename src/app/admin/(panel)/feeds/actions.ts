"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { invalid, type ActionState } from "@/features/admin/action-state";
import { requireAdminAction } from "@/server/auth/guard";
import { createFeedSource, dismissFeedItem, FeedSourceInput, setFeedSourceEnabled } from "@/server/admin/feeds";
import { EntityId, italianValidation } from "@/server/admin/validation";
import { queryOne } from "@/server/db";
import { runFeeds } from "@/server/feeds/ingest";

export async function runFeedsNowAction(): Promise<ActionState> {
  await requireAdminAction();
  // One run every few minutes is plenty, and keeps us polite with the sources.
  const recent = await queryOne<{ recent: boolean }>(
    "SELECT COALESCE(max(last_fetched_at) > now() - interval '5 minutes', false) AS recent FROM feed_sources",
  );
  if (recent?.recent) return { ok: false, message: "La rassegna è stata aggiornata da pochi minuti. Riprova più tardi." };
  try {
    const result = await runFeeds();
    revalidatePath("/admin/feeds");
    const found = result.newItems
      ? `${result.newItems} nuovi articoli: ${result.events} eventi messi in agenda come bozza, ${result.notices} avvisi utili.`
      : "Nessun articolo nuovo.";
    return { ok: result.failedBatches === 0, message: result.failedBatches ? `${found} Una parte non è stata analizzata: riprovo al prossimo giro.` : found };
  } catch (error) {
    console.error("[admin] feeds run", error);
    return { ok: false, message: "Aggiornamento non riuscito. Riprova tra poco." };
  }
}

export async function createFeedSourceAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const actor = await requireAdminAction("admin");
  const parsed = FeedSourceInput.safeParse(Object.fromEntries(form), italianValidation);
  if (!parsed.success) return invalid(parsed.error);
  const id = await createFeedSource(parsed.data, actor);
  if (!id) return { ok: false, message: "Questo feed è già nell’elenco." };
  revalidatePath("/admin/feeds");
  return { ok: true, message: "Fonte aggiunta: verrà letta al prossimo aggiornamento." };
}

export async function toggleFeedSourceAction(id: number, enabled: boolean): Promise<ActionState> {
  const actor = await requireAdminAction("admin");
  const args = z.tuple([EntityId, z.boolean()]).parse([id, enabled]);
  if (!await setFeedSourceEnabled(...args, actor)) return { ok: false, message: "Fonte non trovata." };
  revalidatePath("/admin/feeds");
  return { ok: true, message: enabled ? "Fonte riattivata." : "Fonte sospesa: non verrà più letta." };
}

export async function dismissFeedItemAction(id: number): Promise<ActionState> {
  await requireAdminAction();
  if (!await dismissFeedItem(EntityId.parse(id))) return { ok: false, message: "Articolo non trovato." };
  revalidatePath("/admin/feeds");
  return { ok: true, message: "Articolo nascosto dalla rassegna." };
}
