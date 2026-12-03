"use client";

import { useActionState } from "react";
import { initialState } from "@/features/admin/action-state";
import { ActionMessage, SubmitButton } from "@/features/admin/forms";
import { Field, inputClass } from "@/features/admin/ui";
import { createFeedSourceAction } from "./actions";

export function FeedSourceForm() {
  const [state, action, pending] = useActionState(createFeedSourceAction, initialState);
  const errors = state.fieldErrors;
  return <form action={action} className="space-y-3">
    <fieldset disabled={pending} className="grid gap-3 sm:grid-cols-2">
      <Field label="Nome della testata o dell’ente" error={errors?.name}>
        <input className={inputClass} name="name" required maxLength={100} />
      </Field>
      <Field label="Indirizzo del feed RSS" hint="Spesso è l’indirizzo della pagina seguito da /feed" error={errors?.url}>
        <input className={inputClass} name="url" type="url" required maxLength={500} placeholder="https://…/tag/taormina/feed" />
      </Field>
      <Field label="Note" hint="Per esempio: chi è, perché la usiamo" error={errors?.note} className="sm:col-span-2">
        <input className={inputClass} name="note" maxLength={500} />
      </Field>
      <label className="flex items-center gap-2 text-sm sm:col-span-2">
        <input type="checkbox" name="needs_keyword" className="size-4" />
        Il feed parla anche d’altro: tieni solo gli articoli che nominano Taormina e dintorni
      </label>
    </fieldset>
    <SubmitButton>Aggiungi fonte</SubmitButton>
    <ActionMessage state={state} />
  </form>;
}
