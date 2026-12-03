"use client";

import { useActionState, useState } from "react";
import { initialState } from "@/features/admin/action-state";
import { ActionMessage, SubmitButton } from "@/features/admin/forms";
import { buttonClass, Field, inputClass } from "@/features/admin/ui";
import { renderOutreachEmail } from "@/lib/outreach-email";
import type { OutreachContact } from "@/server/outreach/contacts";
import { editOutreachDraftAction, saveOutreachContactAction, updateOutreachStatusAction } from "../actions";
import { statusLabel } from "../status";

const fields = [
  { name: "business_name", label: "Attività", max: 200, required: true, identity: true },
  { name: "category", label: "Categoria", max: 150 },
  { name: "zone", label: "Zona", max: 150 },
  { name: "address", label: "Indirizzo", max: 350 },
  { name: "contact_name", label: "Referente", max: 200 },
  { name: "phone", label: "Telefono", max: 100, type: "tel" },
  { name: "email", label: "Email", max: 254, type: "email", identity: true },
  { name: "website", label: "Sito web", max: 500, type: "url" },
  { name: "plan", label: "Piano proposto", max: 200 },
] as const satisfies readonly {
  name: keyof OutreachContact; label: string; max: number; required?: boolean; identity?: boolean; type?: string;
}[];

const longFields = [
  { name: "reason", label: "Perché serve a Taoleia", max: 1000 },
  { name: "consent_evidence", label: "Riferimento al consenso", max: 1000, hint: "Indica data, canale e dove è conservata la prova del consenso all’invio. Una modifica dell’email azzera questo campo." },
  { name: "notes", label: "Note interne", max: 4000 },
] as const;

export function ContactDetailsForm({ contact, identityLocked }: { contact: OutreachContact; identityLocked: boolean }) {
  const [state, action, pending] = useActionState(saveOutreachContactAction.bind(null, contact.id), initialState);
  return <form action={action} className="space-y-4">
    <fieldset disabled={pending} className="grid gap-3 sm:grid-cols-2">
      {fields.map((field) => <Field key={field.name} label={field.label} error={state.fieldErrors?.[field.name]}>
        <input className={inputClass} name={field.name} defaultValue={contact[field.name] ?? ""}
          type={"type" in field ? field.type : "text"} maxLength={field.max} required={"required" in field && field.required}
          readOnly={"identity" in field && field.identity && identityLocked} />
      </Field>)}
      <label className="flex items-center gap-2 self-end py-2 text-sm">
        <input name="public_email" type="checkbox" defaultChecked={contact.public_email} /> Recapito pubblico dell’attività
      </label>
      {longFields.map((field) => <Field key={field.name} label={field.label} error={state.fieldErrors?.[field.name]}
        hint={"hint" in field ? field.hint : undefined} className="sm:col-span-2">
        <textarea name={field.name} defaultValue={contact[field.name] ?? ""} rows={3} maxLength={field.max} className={inputClass} />
      </Field>)}
    </fieldset>
    <SubmitButton>Salva contatto</SubmitButton>
    <ActionMessage state={state} />
  </form>;
}

type DraftContact = Pick<OutreachContact, "id" | "subject" | "body" | "updated_at" | "unsubscribe_token" | "public_email">;

export function OutreachDraftForm({ contact, baseUrl, editable, canQueue }: {
  contact: DraftContact; baseUrl: string; editable: boolean; canQueue: boolean;
}) {
  const [subject, setSubject] = useState(contact.subject ?? "");
  const [body, setBody] = useState(contact.body ?? "");
  const [state, action, pending] = useActionState(editOutreachDraftAction.bind(null, contact.id, contact.updated_at), initialState);
  const hasDraft = !!subject.trim() && !!body.trim();
  const preview = renderOutreachEmail({ body, token: contact.unsubscribe_token, baseUrl, publicEmail: contact.public_email });
  return <div className="grid items-start gap-5 xl:grid-cols-2">
    <form action={action} className="space-y-3">
      <Field label="Oggetto" error={state.fieldErrors?.subject}>
        <input className={inputClass} name="subject" required maxLength={160} value={subject}
          onChange={(event) => setSubject(event.target.value)} readOnly={!editable} disabled={pending} />
      </Field>
      <Field label="Testo email" error={state.fieldErrors?.body}>
        <textarea className={inputClass} name="body" required rows={11} maxLength={4000} value={body}
          onChange={(event) => setBody(event.target.value)} readOnly={!editable} disabled={pending} />
      </Field>
      <div className="flex flex-wrap gap-2">
        {editable && <button name="intent" value="save" className={buttonClass("ghost")} disabled={pending || !hasDraft}>Salva bozza</button>}
        {editable && <button name="intent" value="ready" className={buttonClass()} disabled={pending || !hasDraft || !canQueue}>
          Pronta per l’invio
        </button>}
        <button name="intent" value="test" className={buttonClass("ghost")} disabled={pending || !hasDraft}>Invia una prova al proprietario</button>
      </div>
      {pending && <p role="status" className="text-sm">Operazione in corso…</p>}
      {editable && !canQueue && <p className="text-sm text-lagoon-700">Per mettere in coda, genera la bozza e salva l’email con il riferimento al consenso.</p>}
      <ActionMessage state={state} />
    </form>
    <div className="min-w-0 space-y-2">
      <h3 className="text-sm font-semibold">Anteprima email</h3>
      {body.trim() && <iframe className="h-[28rem] w-full rounded-xl border border-lagoon-900/10" title="Anteprima email"
        sandbox="" srcDoc={preview.html} />}
    </div>
  </div>;
}

export function OutreachStatusForm({ id, canReset }: { id: number; canReset: boolean }) {
  const [state, action, pending] = useActionState(updateOutreachStatusAction.bind(null, id), initialState);
  const choices = canReset ? ["new", "replied", "interested", "declined"] as const : ["replied", "interested", "declined"] as const;
  return <form action={action} className="space-y-2">
    <div className="flex flex-wrap items-end gap-3">
      <Field label="Aggiorna stato" error={state.fieldErrors?.status}>
        <select name="status" required defaultValue="" className={inputClass} disabled={pending}>
          <option value="" disabled>Seleziona uno stato</option>
          {choices.map((status) => <option value={status} key={status}>{statusLabel[status]}</option>)}
        </select>
      </Field>
      <SubmitButton variant="ghost">Salva stato</SubmitButton>
    </div>
    <ActionMessage state={state} />
  </form>;
}
