"use client";

import { useActionState } from "react";
import { initialState } from "@/features/admin/action-state";
import { ActionMessage, SubmitButton } from "@/features/admin/forms";
import { Field, inputClass } from "@/features/admin/ui";
import { savePartnerSettingsAction } from "./actions";

export function PartnerSettingsForm({ showAmounts, renewalEmail }: { showAmounts: boolean; renewalEmail: string | null }) {
  const [state, action] = useActionState(savePartnerSettingsAction, initialState);
  return <form action={action} className="max-w-md space-y-4">
    <ActionMessage state={state} />
    <label className="flex items-center gap-2 text-sm">
      <input type="checkbox" name="showAmounts" defaultChecked={showAmounts} />
      Mostra gli importi ai partner
    </label>
    <Field label="Email per il rinnovo">
      <input name="renewalEmail" type="email" maxLength={254} defaultValue={renewalEmail ?? ""} className={inputClass} />
    </Field>
    <SubmitButton>Salva impostazioni</SubmitButton>
  </form>;
}
