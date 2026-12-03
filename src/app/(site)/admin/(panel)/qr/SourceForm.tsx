"use client";

import { useActionState } from "react";
import { initialState } from "@/features/admin/action-state";
import { ActionMessage, SubmitButton } from "@/features/admin/forms";
import { Field, inputClass } from "@/features/admin/ui";
import { createSourceAction } from "./actions";

export function SourceForm({ activities, kinds }: {
  activities: { id: number; name: string }[];
  kinds: [string, string][];
}) {
  const [state, action, pending] = useActionState(async (previous: typeof initialState, form: FormData) => {
    const result = await createSourceAction(previous, form);
    return { ...result, values: Object.fromEntries(form) };
  }, initialState as typeof initialState & { values?: Record<string, FormDataEntryValue> });
  const errors = state.fieldErrors;
  const value = (name: string) => String(state.values?.[name] ?? "");
  return <form action={action} className="space-y-3">
    <fieldset disabled={pending} className="grid gap-3 sm:grid-cols-2">
      <Field label="Nome" error={errors?.name}>
        <input className={inputClass} name="name" defaultValue={value("name")} required maxLength={200} />
      </Field>
      <Field label="Codice URL" hint="Per esempio hotel-belvedere" error={errors?.slug}>
        <input className={inputClass} name="slug" defaultValue={value("slug")} required maxLength={63}
          pattern="[a-z0-9][a-z0-9\-]{0,62}" />
      </Field>
      <Field label="Tipo" error={errors?.kind}>
        <select className={inputClass} name="kind" defaultValue={value("kind") || "hotel"}>
          {kinds.map(([key, label]) => <option key={key} value={key}>{label}</option>)}
        </select>
      </Field>
      <Field label="Collega un’attività" error={errors?.activity_id}>
        <select className={inputClass} name="activity_id" defaultValue={value("activity_id")}>
          <option value="">Nessuna attività</option>
          {activities.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
        </select>
      </Field>
      <Field label="Note" error={errors?.notes} className="sm:col-span-2">
        <textarea className={inputClass} name="notes" defaultValue={value("notes")} rows={2} maxLength={4000} />
      </Field>
    </fieldset>
    <SubmitButton>Crea sorgente QR</SubmitButton>
    <ActionMessage state={state} />
  </form>;
}
