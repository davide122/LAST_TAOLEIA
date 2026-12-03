"use client";

import { useActionState } from "react";
import { initialState } from "@/features/admin/action-state";
import { ActionMessage, SubmitButton } from "@/features/admin/forms";
import { Field, inputClass, Panel } from "@/features/admin/ui";
import type { EventRecord } from "@/server/admin/events";
import { saveEventAction } from "./actions";

export function EventForm({ event, activities }: { event?: EventRecord; activities: { id: number; name: string }[] }) {
  const [state, action, pending] = useActionState(async (previous: typeof initialState, form: FormData) => {
    const result = await saveEventAction(event?.id ?? null, previous, form);
    // Keep the submitted values available when validation returns an error.
    return { ...result, values: Object.fromEntries(form) };
  }, initialState as typeof initialState & { values?: Record<string, FormDataEntryValue> });
  const errors = state.fieldErrors;
  const value = (name: keyof EventRecord) => String(state.values?.[name] ?? event?.[name] ?? "");
  return <Panel title="Dettagli dell’evento">
    <form action={action} className="space-y-4">
      <fieldset disabled={pending} className="grid gap-4 sm:grid-cols-2">
        <Field label="Titolo" error={errors?.title}>
          <input className={inputClass} name="title" defaultValue={value("title")} required maxLength={200} />
        </Field>
        <Field label="Categoria" error={errors?.category}>
          <input className={inputClass} name="category" defaultValue={value("category")} required maxLength={100} />
        </Field>
        <Field label="Descrizione" error={errors?.description} className="sm:col-span-2">
          <textarea className={inputClass} name="description" rows={5} defaultValue={value("description")} maxLength={12000} />
        </Field>
        <Field label="Inizio" hint="Ora di Taormina" error={errors?.starts_at}>
          <input className={inputClass} name="starts_at" type="datetime-local" defaultValue={value("starts_at")} required />
        </Field>
        <Field label="Fine" hint="Ora di Taormina" error={errors?.ends_at}>
          <input className={inputClass} name="ends_at" type="datetime-local" defaultValue={value("ends_at")} />
        </Field>
        <Field label="Luogo" error={errors?.venue_name}>
          <input className={inputClass} name="venue_name" defaultValue={value("venue_name")} maxLength={200} />
        </Field>
        <Field label="Collega un’attività" error={errors?.activity_id}>
          <select className={inputClass} name="activity_id" defaultValue={value("activity_id")}>
            <option value="">Nessuna attività</option>
            {activities.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
          </select>
        </Field>
        <Field label="Indirizzo" error={errors?.address} className="sm:col-span-2">
          <input className={inputClass} name="address" defaultValue={value("address")} maxLength={300} />
        </Field>
        <Field label="Latitudine" error={errors?.latitude}>
          <input className={inputClass} name="latitude" type="number" step="any" min={-90} max={90} defaultValue={value("latitude")} />
        </Field>
        <Field label="Longitudine" error={errors?.longitude}>
          <input className={inputClass} name="longitude" type="number" step="any" min={-180} max={180} defaultValue={value("longitude")} />
        </Field>
        <Field label="URL immagine" error={errors?.image_url}>
          <input className={inputClass} name="image_url" type="url" defaultValue={value("image_url")} maxLength={2048} />
        </Field>
        <Field label="URL biglietti" error={errors?.ticket_url}>
          <input className={inputClass} name="ticket_url" type="url" defaultValue={value("ticket_url")} maxLength={2048} />
        </Field>
        <Field label="Prezzo" error={errors?.price_label}>
          <input className={inputClass} name="price_label" defaultValue={value("price_label")} placeholder="Gratuito, da 20 €…" maxLength={100} />
        </Field>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="sponsored" defaultChecked={state.values ? state.values.sponsored === "on" : event?.sponsored} />
          Evento sponsorizzato
        </label>
      </fieldset>
      <SubmitButton>{event ? "Salva evento" : "Crea evento"}</SubmitButton>
      <ActionMessage state={state} />
    </form>
  </Panel>;
}
