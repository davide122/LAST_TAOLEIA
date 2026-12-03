"use client";

import { useActionState, useRef } from "react";
import { createPartnerOfferAction } from "@/app/(site)/partner/actions";
import { initialState } from "@/features/admin/action-state";
import { ActionMessage, SubmitButton } from "@/features/admin/forms";
import { OfferFields } from "@/features/admin/OfferFields";

export function OfferCreation() {
  const requestKey = useRef<string | null>(null);
  const [state, action, pending] = useActionState(async (previous: typeof initialState, form: FormData) => {
    requestKey.current ??= crypto.randomUUID();
    form.set("request_key", requestKey.current);
    const result = await createPartnerOfferAction(previous, form);
    if (result.ok) requestKey.current = null;
    return {
      ...result,
      values: result.ok ? undefined : Object.fromEntries(form),
      weekdays: result.ok ? [] : form.getAll("weekdays").map(Number),
    };
  }, initialState as typeof initialState & { values?: Record<string, FormDataEntryValue>; weekdays?: number[] });
  return <form action={action} className="space-y-3">
    <fieldset disabled={pending} className="grid gap-3 sm:grid-cols-2">
      <OfferFields partner value={(name) => String(state.values?.[name] ?? "")}
        weekdays={state.weekdays ?? []} errors={state.fieldErrors} />
    </fieldset>
    <SubmitButton pendingLabel="Invio…">Invia offerta per approvazione</SubmitButton>
    <ActionMessage state={state} />
  </form>;
}
