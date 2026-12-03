"use client";

import { useUnsavedChanges } from "@/features/admin/unsaved";
import { useActionState, useState } from "react";
import { initialState, type ActionState } from "@/features/admin/action-state";
import { ActionMessage, SubmitButton } from "@/features/admin/forms";
import { Field, inputClass } from "@/features/admin/ui";
import { FOUNDERS_DISCOUNT, PLANS, formatEuro, parseEuroCents, planByLabel, planPeriodEnd, type Plan } from "@/lib/plans";
import { addPaymentAction, duplicateActivityAction, updatePaymentAction } from "./actions";

import type { ActivityPayment } from "@/server/admin/sponsorship";

const DATE_FIELDS = [
  ["paid_at", "Data del pagamento"],
  ["period_start", "Inizio del periodo"],
  ["period_end", "Fine del periodo"],
] as const;

export function PaymentForm({ activityId, today, defaultEnd, payment }: {
  activityId: number; today: string; defaultEnd: string; payment?: ActivityPayment;
}) {
  const defaults = payment ? {
    amount: (payment.amount_cents / 100).toFixed(2).replace(".", ","),
    paid_at: payment.paid_at,
    period_start: payment.period_start,
    period_end: payment.period_end,
    plan: payment.plan ?? "",
    notes: payment.notes ?? "",
  } : { amount: "", paid_at: today, period_start: today, period_end: defaultEnd, plan: "", notes: "" };
  const [values, setValues] = useState(defaults);
  const [saved, setSaved] = useState(() => JSON.stringify(defaults));
  useUnsavedChanges(JSON.stringify(values) !== saved);
  const [state, action, pending] = useActionState(async (previous: ActionState, form: FormData) => {
    const result = payment ? await updatePaymentAction(activityId, payment.id, previous, form)
      : await addPaymentAction(activityId, previous, form);
    if (result.ok) {
      const current = payment ? values : defaults;
      setValues(current);
      setSaved(JSON.stringify(current));
    }
    return result;
  }, initialState);


  return (
    <form action={action} className="space-y-3">
      <fieldset disabled={pending} className="min-w-0 space-y-3">
        <legend className="mb-3 text-sm font-semibold">{payment ? "Modifica pagamento" : "Registra un pagamento"}</legend>
        <PaymentFields values={values} onChange={(name, value) => setValues((current) => ({ ...current, [name]: value }))}
          errors={state.fieldErrors} />
        <SubmitButton>{payment ? "Salva pagamento" : "Registra pagamento"}</SubmitButton>
      </fieldset>
      <ActionMessage state={state} />
    </form>
  );
}


export type PaymentValues = Record<"amount" | "paid_at" | "period_start" | "period_end" | "plan" | "notes", string>;

export function PaymentFields({ values, onChange, errors, requiredDetails = false }: {
  values: PaymentValues;
  onChange: (field: keyof PaymentValues, value: string) => void;
  errors?: Record<string, string>;
  requiredDetails?: boolean;
}) {
  function field(name: keyof PaymentValues) {
    return {
      name,
      value: values[name],
      onChange: (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => onChange(name, event.target.value),
      className: inputClass,
    };
  }
  const plan = planByLabel(values.plan);
  // A plan written before the price list existed ("premium"): kept as it is.
  const legacy = values.plan.trim() && !plan ? values.plan : null;
  const founders = values.notes.includes(FOUNDERS_NOTE);
  const declared = parseEuroCents(values.amount);

  function choose(next: Plan) {
    const previous = plan;
    onChange("plan", next.label);
    // Prefill the list price unless a different amount was typed on purpose.
    const typed = declared !== null && (!previous || declared !== priceFor(previous, founders));
    if (!typed) onChange("amount", centsToInput(priceFor(next, founders)));
    if (values.period_start) onChange("period_end", planPeriodEnd(values.period_start, next.months));
  }

  function toggleFounders(on: boolean) {
    onChange("notes", on ? [FOUNDERS_NOTE, values.notes].filter(Boolean).join(" · ") : values.notes.replace(FOUNDERS_NOTE, "").replace(/^\s*·\s*|\s*·\s*$/g, "").trim());
    if (plan) onChange("amount", centsToInput(priceFor(plan, on)));
  }

  return (
    <div className="space-y-4">
      <fieldset>
        <legend className="mb-2 text-sm font-medium text-lagoon-900">Pacchetto scelto{requiredDetails ? " *" : ""}</legend>
        <input type="hidden" name="plan" value={values.plan} />
        <div role="radiogroup" className="grid gap-2 sm:grid-cols-2">
          {PLANS.map((option) => {
            const selected = plan?.id === option.id;
            return (
              <button key={option.id} type="button" role="radio" aria-checked={selected} onClick={() => choose(option)}
                className={`rounded-2xl p-3 text-left transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lagoon-700 ${selected ? "bg-lagoon-900 text-sand-50 shadow-md" : "bg-white ring-1 ring-lagoon-900/10 hover:ring-lagoon-900/30"}`}>
                <span className="flex items-baseline justify-between gap-2">
                  <span className="font-display text-lg">{option.label}</span>
                  <span className={`text-sm font-semibold tabular-nums ${selected ? "text-terracotta-300" : "text-terracotta-700"}`}>{formatEuro(option.listCents)}</span>
                </span>
                <span className={`block text-xs ${selected ? "text-sand-100/80" : "text-lagoon-700/70"}`}>{option.quote}</span>
                <span className={`mt-1 block text-xs ${selected ? "text-sand-100" : "text-lagoon-800"}`}>{option.summary}</span>
              </button>
            );
          })}
        </div>
        {legacy && <p className="mt-2 text-xs text-lagoon-700/70">Piano registrato in precedenza: <strong>{legacy}</strong>. Sceglilo dal listino per aggiornarlo.</p>}
        {errors?.plan && <p className="mt-1 text-xs text-red-700">{errors.plan}</p>}
      </fieldset>

      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Importo pagato in euro" error={errors?.amount}
          hint={plan ? paymentHint(plan, declared, founders) : "Quanto ha pagato davvero l’attività."}>
          <input {...field("amount")} inputMode="decimal" placeholder="340,00" required maxLength={11} />
        </Field>
        <label className="flex items-center gap-2 self-center text-sm font-medium">
          <input type="checkbox" checked={founders} onChange={(e) => toggleFounders(e.target.checked)} />
          Sconto Founders −{Math.round(FOUNDERS_DISCOUNT * 100)}% (prime attività)
        </label>
        {DATE_FIELDS.map(([name, label]) => (
          <Field key={name} label={label} error={errors?.[name]}>
            <input {...field(name)} type="date" required onChange={(event) => {
              onChange(name, event.target.value);
              if (name === "period_start" && plan && event.target.value) onChange("period_end", planPeriodEnd(event.target.value, plan.months));
            }} />
          </Field>
        ))}
        <Field label="Note" error={errors?.notes} className="sm:col-span-2" hint="Ad esempio: pagato in contanti, prima rata, sconto concordato.">
          <textarea {...field("notes")} rows={2} maxLength={2000} />
        </Field>
      </div>
    </div>
  );
}

const FOUNDERS_NOTE = "Sconto Founders";

function priceFor(plan: Plan, founders: boolean) {
  return founders ? Math.round(plan.listCents * (1 - FOUNDERS_DISCOUNT)) : plan.listCents;
}

function centsToInput(cents: number) {
  return (cents / 100).toFixed(2).replace(".", ",");
}

function paymentHint(plan: Plan, declared: number | null, founders: boolean) {
  const list = `Listino ${plan.label}: ${formatEuro(plan.listCents)}`;
  if (declared === null || declared === plan.listCents) return list;
  if (founders && declared === priceFor(plan, true)) return `${list} · sconto Founders applicato`;
  if (declared > plan.listCents) return `${list} · importo superiore al listino`;
  const discount = Math.round((1 - declared / plan.listCents) * 100);
  return `${list} · sconto del ${discount}%: scrivi il motivo nelle note`;
}

export function DuplicatePaymentForm({ id, today, defaultEnd }: { id: number; today: string; defaultEnd: string }) {
  const [values, setValues] = useState<PaymentValues>({
    amount: "", plan: "", notes: "", paid_at: today, period_start: today, period_end: defaultEnd,
  });
  const [state, action, pending] = useActionState(duplicateActivityAction.bind(null, id), initialState);
  return <form action={action} className="space-y-3">
    <fieldset disabled={pending}>
      <PaymentFields values={values} requiredDetails errors={state.fieldErrors}
        onChange={(name, value) => setValues((current) => ({ ...current, [name]: value }))} />
    </fieldset>
    <SubmitButton>Crea copia</SubmitButton>
    <ActionMessage state={state} />
  </form>;
}
