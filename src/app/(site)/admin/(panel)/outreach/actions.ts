"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { invalid, type ActionState } from "@/features/admin/action-state";
import { OUTREACH_BATCH_CAP, type OutreachBatch, type OutreachPlan } from "@/lib/outreach-batch";
import { EntityId, italianValidation } from "@/server/admin/validation";
import { requireAdminAction } from "@/server/auth/guard";
import { composeOutreach } from "@/server/outreach/compose";
import {
  ContactFields, getContact, MailDraft, ManualStatus, OutreachEmail, OutreachSettingsInput, saveContact,
  saveContactEmail, saveOutreachDraft, setManualOutreachStatus, suppressContact, updateOutreachSettings,
} from "@/server/outreach/contacts";
import { planOutreach, runOutreach, sendOutreachTest } from "@/server/outreach/send";

function refresh(id?: number) {
  revalidatePath("/admin/outreach");
  if (id) revalidatePath(`/admin/outreach/${id}`);
}

function duplicateContact(error: unknown): ActionState {
  const parsed = z.object({ code: z.literal("23505"), constraint: z.string() }).safeParse(error);
  if (!parsed.success) throw error;
  const email = parsed.data.constraint === "outreach_contact_email";
  return {
    ok: false,
    message: email ? "Questo indirizzo è già associato a un contatto." : "Questo nome è già nell’elenco.",
  };
}

export async function saveOutreachSettingsAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  await requireAdminAction("admin");
  const settings = OutreachSettingsInput.safeParse(Object.fromEntries(form), italianValidation);
  if (!settings.success) return invalid(settings.error);
  await updateOutreachSettings(settings.data);
  refresh();
  return { ok: true, message: "Impostazioni salvate." };
}

const batchSelection = z.union([
  z.object({ ids: z.array(EntityId).min(1).max(OUTREACH_BATCH_CAP) }),
  z.object({ next: z.number().int().min(1).max(OUTREACH_BATCH_CAP) }),
]);

export async function planOutreachAction(input: unknown): Promise<OutreachPlan> {
  await requireAdminAction("admin");
  const parsed = batchSelection.safeParse(input);
  if (!parsed.success) return { recipients: [], outcomes: [], message: `Seleziona da 1 a ${OUTREACH_BATCH_CAP} contatti per lotto.` };
  try {
    const selection = parsed.data;
    return await planOutreach("ids" in selection ? { ids: [...new Set(selection.ids)] } : selection);
  } catch {
    return { recipients: [], outcomes: [], message: "Non è stato possibile preparare il lotto. Riprova." };
  }
}

const confirmedBatch = z.array(z.object({ id: EntityId, updated_at: z.string().min(1).max(48) })).min(1).max(OUTREACH_BATCH_CAP);

export async function sendOutreachBatchAction(input: unknown): Promise<OutreachBatch> {
  const actor = await requireAdminAction("admin");
  const parsed = confirmedBatch.safeParse(input);
  if (!parsed.success) return { outcomes: [], message: "Il lotto non è valido. Seleziona di nuovo i contatti." };
  try {
    return await runOutreach(parsed.data, actor);
  } catch {
    return { outcomes: [], message: "Invio interrotto. Verifica lo stato dei contatti nelle schede." };
  } finally {
    refresh();
    for (const { id } of parsed.data) revalidatePath(`/admin/outreach/${id}`);
  }
}

export async function saveOutreachEmailAction(id: number, _prev: ActionState, form: FormData): Promise<ActionState> {
  const actor = await requireAdminAction("admin");
  const parsed = z.object({ email: OutreachEmail }).safeParse(Object.fromEntries(form), italianValidation);
  if (!parsed.success) return invalid(parsed.error);
  try {
    if (!await saveContactEmail(EntityId.parse(id), parsed.data.email, actor)) return { ok: false, message: "Indirizzo non più modificabile." };
  } catch (error) {
    return duplicateContact(error);
  }
  refresh(id);
  return { ok: true, message: "Indirizzo salvato." };
}

export async function saveOutreachContactAction(id: number, _prev: ActionState, form: FormData): Promise<ActionState> {
  const actor = await requireAdminAction("admin");
  const fields = ContactFields.safeParse(Object.fromEntries(form), italianValidation);
  if (!fields.success) return invalid(fields.error);
  try {
    if (!await saveContact(EntityId.parse(id), fields.data, actor)) return { ok: false, message: "Il contatto è cambiato. Ricarica la scheda." };
  } catch (error) {
    return duplicateContact(error);
  }
  refresh(id);
  return { ok: true, message: "Contatto salvato." };
}

export async function generateOutreachAction(id: number): Promise<ActionState> {
  const actor = await requireAdminAction("admin");
  const contact = await getContact(EntityId.parse(id));
  if (!contact || !["new", "ready"].includes(contact.status) || contact.sent_at || contact.send_claimed_at) {
    return { ok: false, message: "La bozza di questo contatto non è modificabile." };
  }
  const draft = await composeOutreach(contact);
  if (!await saveOutreachDraft(id, draft, "generated", actor, contact.updated_at)) {
    return { ok: false, message: "Il contatto è cambiato durante la scrittura. Riprova." };
  }
  refresh(id);
  return { ok: true, message: "Bozza scritta. Puoi rileggerla e metterla in coda." };
}

export async function editOutreachDraftAction(id: number, updatedAt: string, _prev: ActionState, form: FormData): Promise<ActionState> {
  const actor = await requireAdminAction("admin");
  const contactId = EntityId.parse(id);
  const parsed = MailDraft.extend({ intent: z.enum(["save", "ready", "test"]).default("save") })
    .safeParse(Object.fromEntries(form), italianValidation);
  if (!parsed.success) return invalid(parsed.error);
  const { intent, subject, body } = parsed.data;
  if (intent === "test") {
    const contact = await getContact(contactId);
    if (!contact) return { ok: false, message: "Contatto non trovato." };
    try {
      await sendOutreachTest({ subject, body, public_email: contact.public_email });
      return { ok: true, message: "Prova inviata al proprietario." };
    } catch {
      return { ok: false, message: "Prova non inviata. Verifica le impostazioni SMTP e l’indirizzo del proprietario." };
    }
  }
  if (!await saveOutreachDraft(contactId, { subject, body }, intent, actor, z.string().max(48).parse(updatedAt))) {
    return { ok: false, message: intent === "ready"
      ? "Per mettere in coda serve una bozza generata, un indirizzo utilizzabile e il riferimento al consenso. Se il contatto è cambiato, ricarica la scheda."
      : "La bozza è cambiata o non è più modificabile. Ricarica la scheda." };
  }
  refresh(id);
  return { ok: true, message: intent === "ready" ? "Email messa in coda." : "Bozza salvata." };
}

export async function updateOutreachStatusAction(id: number, _prev: ActionState, form: FormData): Promise<ActionState> {
  const actor = await requireAdminAction("admin");
  const parsed = z.object({ status: ManualStatus }).safeParse(Object.fromEntries(form), italianValidation);
  if (!parsed.success) return invalid(parsed.error);
  if (!await setManualOutreachStatus(EntityId.parse(id), parsed.data.status, actor)) return { ok: false, message: "Stato non modificabile." };
  refresh(id);
  return { ok: true, message: "Stato aggiornato." };
}

export async function suppressOutreachAction(id: number): Promise<ActionState> {
  const actor = await requireAdminAction("admin");
  if (!await suppressContact(EntityId.parse(id), actor)) return { ok: false, message: "Contatto non trovato." };
  refresh(id);
  return { ok: true, message: "Contatto escluso dagli invii." };
}
