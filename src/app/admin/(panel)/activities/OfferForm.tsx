"use client";

import { LANGUAGES, LANGUAGE_NAMES } from "@/lib/i18n";
import { useActionState } from "react";
import { initialState } from "@/features/admin/action-state";
import { ActionMessage, SubmitButton } from "@/features/admin/forms";
import { Field, inputClass } from "@/features/admin/ui";
import type { AdminOffer } from "@/server/admin/offers";
import { saveOfferAction } from "./offer-actions";

export function OfferForm({ activityId, offer }: { activityId: number; offer?: AdminOffer }) {
  const [state, action, pending] = useActionState(async (previous: typeof initialState, form: FormData) => {
    const result = await saveOfferAction(activityId, offer?.id ?? null, previous, form);
    return { ...result, values: result.ok ? undefined : Object.fromEntries(form) };
  }, initialState as typeof initialState & { values?: Record<string, FormDataEntryValue> });
  const errors = state.fieldErrors;
  const value = (name: keyof AdminOffer) => String(state.values?.[name] ?? offer?.[name] ?? "");
  return <form action={action} className="space-y-3">
    <fieldset disabled={pending} className="grid gap-3 sm:grid-cols-2">
      <Field label="Titolo" error={errors?.title}>
        <input className={inputClass} name="title" defaultValue={value("title")} required maxLength={200} />
      </Field>
      <Field label="Codice" error={errors?.code}>
        <input className={inputClass} name="code" defaultValue={value("code")} required maxLength={100} />
      </Field>
      <Field label="Descrizione" error={errors?.description} className="sm:col-span-2">
        <textarea className={inputClass} name="description" rows={3} defaultValue={value("description")} maxLength={12000} />
      </Field>
      <Field label="Valida dal" hint="Ora di Taormina" error={errors?.valid_from}>
        <input className={inputClass} name="valid_from" type="datetime-local" defaultValue={value("valid_from")} required />
      </Field>
      <Field label="Valida fino al" hint="Ora di Taormina" error={errors?.valid_to}>
        <input className={inputClass} name="valid_to" type="datetime-local" defaultValue={value("valid_to")} required />
      </Field>
      <Field label="Utilizzi massimi" hint="Lascia vuoto per un numero illimitato." error={errors?.max_redemptions}>
        <input className={inputClass} name="max_redemptions" type="number" step={1} min={Math.max(1, offer?.redemptions ?? 0)}
          max={2147483647} defaultValue={value("max_redemptions")} />
      </Field>
      <label className="flex items-center gap-2 text-sm">
        <input name="active" type="checkbox" defaultChecked={state.values ? state.values.active === "on" : offer?.active ?? true} /> Offerta attiva
      </label>
      <details className="sm:col-span-2" open={Object.keys(errors ?? {}).some((key) => key.startsWith("translations.")) || undefined}>
        <summary className="cursor-pointer text-sm font-medium">Traduzioni facoltative</summary>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          {LANGUAGES.filter((lang) => lang !== "it").map((lang) => {
            const prefix = `translations.${lang}`;
            const title = `${prefix}.title`;
            const description = `${prefix}.description`;
            return <div key={lang} className="space-y-2 rounded-xl border border-lagoon-900/10 p-3">
              <p className="text-sm font-semibold">{LANGUAGE_NAMES[lang]}</p>
              <Field label="Titolo" error={errors?.[title]}>
                <input className={inputClass} name={title} maxLength={200}
                  defaultValue={String(state.values?.[title] ?? offer?.translations[lang]?.title ?? "")} />
              </Field>
              <Field label="Descrizione" error={errors?.[description]}>
                <textarea className={inputClass} name={description} rows={2} maxLength={12000}
                  defaultValue={String(state.values?.[description] ?? offer?.translations[lang]?.description ?? "")} />
              </Field>
            </div>;
          })}
        </div>
      </details>
    </fieldset>
    <SubmitButton>{offer ? "Salva offerta" : "Crea offerta"}</SubmitButton>
    <ActionMessage state={state} />
  </form>;
}
