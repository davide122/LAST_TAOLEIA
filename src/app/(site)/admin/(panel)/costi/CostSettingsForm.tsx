"use client";

import { useActionState } from "react";
import { ActionMessage, SubmitButton } from "@/features/admin/forms";
import { initialState } from "@/features/admin/action-state";
import { Field, inputClass } from "@/features/admin/ui";
import type { AiCostSettings } from "@/lib/ai-prices";
import { saveAiCostSettingsAction } from "./actions";

const it = (n: number) => String(n).replace(".", ",");

export function CostSettingsForm({ settings }: { settings: AiCostSettings }) {
  const [state, action] = useActionState(saveAiCostSettingsAction, initialState);
  const err = (k: string) => state.fieldErrors?.[k];
  return (
    <form action={action} className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <Field label="Canone ElevenLabs al mese (€)" error={err("elevenMonthlyEur")} hint="Quanto paghi di abbonamento.">
          <input name="elevenMonthlyEur" defaultValue={it(settings.elevenMonthlyEur)} inputMode="decimal" className={inputClass} />
        </Field>
        <Field label="Crediti inclusi nel piano" error={err("elevenIncludedCredits")} hint="Es. 100000 per il piano Creator.">
          <input name="elevenIncludedCredits" defaultValue={settings.elevenIncludedCredits} inputMode="numeric" className={inputClass} />
        </Field>
        <Field label="Costo crediti extra (€ ogni 1000)" error={err("elevenExtraEurPer1k")} hint="Se superi i crediti inclusi.">
          <input name="elevenExtraEurPer1k" defaultValue={it(settings.elevenExtraEurPer1k)} inputMode="decimal" className={inputClass} />
        </Field>
        <Field label="Giorno di rinnovo ElevenLabs" error={err("elevenRenewalDay")} hint="Quando si azzerano i crediti (1–28).">
          <input name="elevenRenewalDay" defaultValue={settings.elevenRenewalDay} inputMode="numeric" className={inputClass} />
        </Field>
        <Field label="Cambio dollaro → euro" error={err("usdToEur")} hint="OpenAI fattura in dollari.">
          <input name="usdToEur" defaultValue={it(settings.usdToEur)} inputMode="decimal" className={inputClass} />
        </Field>
      </div>
      <SubmitButton>Salva prezzi</SubmitButton>
      <ActionMessage state={state} />
    </form>
  );
}
