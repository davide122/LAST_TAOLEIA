"use client";

import { useActionState, useState } from "react";
import { initialState } from "@/features/admin/action-state";
import { ActionMessage, SubmitButton } from "@/features/admin/forms";
import { Field, inputClass } from "@/features/admin/ui";
import { saveLeadNotesAction } from "./actions";

export function LeadNotes({ id, notes }: { id: number; notes: string | null }) {
  const [value, setValue] = useState(notes ?? "");
  const [state, action, pending] = useActionState(saveLeadNotesAction.bind(null, id), initialState);
  return <form action={action} className="space-y-2">
    <Field label="Note interne" error={state.fieldErrors?.notes}>
      <textarea name="notes" value={value} onChange={(event) => setValue(event.target.value)} className={inputClass} rows={2} maxLength={4000} disabled={pending} />
    </Field>
    <SubmitButton variant="ghost">Salva note</SubmitButton>
    <ActionMessage state={state} />
  </form>;
}
