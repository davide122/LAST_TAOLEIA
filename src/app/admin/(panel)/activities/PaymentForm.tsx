"use client";

import { useUnsavedChanges } from "@/features/admin/unsaved";
import { useActionState, useState } from "react";
import { initialState, type ActionState } from "@/features/admin/action-state";
import { ActionMessage, SubmitButton } from "@/features/admin/forms";
import { Field, inputClass } from "@/features/admin/ui";
import { addPaymentAction, updatePaymentAction } from "./actions";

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

  function field(name: keyof typeof defaults) {
    return {
      name,
      value: values[name],
      onChange: (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
        const value = event.target.value;
        setValues((current) => ({ ...current, [name]: value }));
      },
      className: inputClass,
    };
  }

  return (
    <form action={action} className="space-y-3">
      <fieldset disabled={pending} className="min-w-0 space-y-3">
        <legend className="mb-3 text-sm font-semibold">{payment ? "Modifica pagamento" : "Registra un pagamento"}</legend>
        <Field label="Importo in euro" error={state.fieldErrors?.amount}>
          <input {...field("amount")} inputMode="decimal" placeholder="150,00" required maxLength={11} />
        </Field>
        {DATE_FIELDS.map(([name, label]) => (
          <Field key={name} label={label} error={state.fieldErrors?.[name]}>
            <input {...field(name)} type="date" required />
          </Field>
        ))}
        <Field label="Piano" error={state.fieldErrors?.plan}>
          <input {...field("plan")} placeholder="base o premium" maxLength={50} />
        </Field>
        <Field label="Note" error={state.fieldErrors?.notes}>
          <textarea {...field("notes")} rows={2} maxLength={2000} />
        </Field>
        <SubmitButton>{payment ? "Salva pagamento" : "Registra pagamento"}</SubmitButton>
      </fieldset>
      <ActionMessage state={state} />
    </form>
  );
}
