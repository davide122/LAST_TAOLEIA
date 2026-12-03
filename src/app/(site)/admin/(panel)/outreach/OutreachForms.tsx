"use client";

import { useActionState, useState } from "react";
import { initialState } from "@/features/admin/action-state";
import { ActionMessage, SubmitButton } from "@/features/admin/forms";
import { buttonClass, Field, inputClass } from "@/features/admin/ui";
import { saveOutreachEmailAction, saveOutreachSettingsAction } from "./actions";

export function OutreachSettingsForm({ enabled, limit }: { enabled: boolean; limit: number }) {
  const [state, action, pending] = useActionState(saveOutreachSettingsAction, initialState);
  return <form action={action} className="space-y-3">
    <div className="flex flex-wrap items-end gap-4">
      <label className="flex h-10 items-center gap-2 text-sm font-medium">
        <input type="checkbox" name="enabled" defaultChecked={enabled} disabled={pending} /> Abilita l’invio manuale
      </label>
      <Field label="Limite giornaliero" error={state.fieldErrors?.daily_limit}>
        <input type="number" name="daily_limit" min={1} max={40} required defaultValue={limit} className={`${inputClass} w-24`} disabled={pending} />
      </Field>
      <SubmitButton>Salva impostazioni</SubmitButton>
    </div>
    <ActionMessage state={state} />
  </form>;
}

export function InlineOutreachEmail({ id, email, business }: { id: number; email: string | null; business: string }) {
  const [value, setValue] = useState(email ?? "");
  const [state, action, pending] = useActionState(saveOutreachEmailAction.bind(null, id), initialState);
  return <form action={action} className="space-y-1">
    <div className="flex items-center gap-2">
      <input className={inputClass} aria-label={`Email di ${business}`} aria-invalid={!!state.fieldErrors?.email}
        type="email" name="email" maxLength={254} value={value} onChange={(event) => setValue(event.target.value)} disabled={pending} />
      <button className={buttonClass("ghost", "sm")} disabled={pending || value.trim().toLowerCase() === (email ?? "")}>
        {pending ? "…" : "Salva"}
      </button>
    </div>
    {state.fieldErrors?.email && <p className="text-xs text-red-700">{state.fieldErrors.email}</p>}
    <ActionMessage state={state} />
  </form>;
}
