"use client";

import { useUnsavedChanges } from "@/features/admin/unsaved";
import { useActionState, useState } from "react";
import { initialState, type ActionState } from "@/features/admin/action-state";
import { ActionMessage, SubmitButton } from "@/features/admin/forms";
import { Field, inputClass } from "@/features/admin/ui";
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
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <Field label="Importo in euro" error={errors?.amount}>
        <input {...field("amount")} inputMode="decimal" placeholder="150,00" required maxLength={11} />
      </Field>
      {DATE_FIELDS.map(([name, label]) => (
        <Field key={name} label={label} error={errors?.[name]}>
          <input {...field(name)} type="date" required />
        </Field>
      ))}
      <Field label="Piano" error={errors?.plan} className="sm:col-span-2">
        <input {...field("plan")} placeholder="Base o Premium" maxLength={50} required={requiredDetails} />
      </Field>
      <Field label="Note" error={errors?.notes} className="sm:col-span-2">
        <textarea {...field("notes")} rows={2} maxLength={2000} />
      </Field>
    </div>
  );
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
