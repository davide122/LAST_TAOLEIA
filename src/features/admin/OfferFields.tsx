import { WEEKDAYS_IT } from "@/lib/availability";
import { Field, inputClass } from "./ui";

type OfferField = "title" | "description" | "code" | "discount_label" | "valid_from" | "valid_to" | "max_redemptions";

export function OfferFields({ value, weekdays, errors, partner = false, minimumRedemptions = 1 }: {
  value: (name: OfferField) => string;
  weekdays: number[];
  errors?: Record<string, string>;
  partner?: boolean;
  minimumRedemptions?: number;
}) {
  return <>
    <Field label="Titolo" error={errors?.title}>
      <input className={inputClass} name="title" defaultValue={value("title")} required maxLength={200} />
    </Field>
    <Field label={partner ? "Codice (facoltativo)" : "Codice"} error={errors?.code}
      hint={partner ? "Lascia vuoto per generare il codice automaticamente." : undefined}>
      <input className={inputClass} name="code" defaultValue={value("code")} required={!partner} maxLength={100} />
    </Field>
    <Field label="Sconto o vantaggio" error={errors?.discount_label}>
      <input className={inputClass} name="discount_label" defaultValue={value("discount_label")}
        placeholder="-10%, calice omaggio…" required={partner} maxLength={100} />
    </Field>
    <Field label="Utilizzi massimi" hint="Lascia vuoto per un numero illimitato." error={errors?.max_redemptions}>
      <input className={inputClass} name="max_redemptions" type="number" step={1} min={minimumRedemptions}
        max={2147483647} defaultValue={value("max_redemptions")} />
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
    <fieldset className="space-y-2 sm:col-span-2">
      <legend className="text-sm font-medium">Giorni di validità</legend>
      <p className="text-xs text-lagoon-700">Lascia tutte le caselle vuote per renderla valida ogni giorno.</p>
      <div className="flex flex-wrap gap-x-4 gap-y-2">
        {WEEKDAYS_IT.map((label, index) => <label key={label} className="flex items-center gap-1.5 text-sm">
          <input type="checkbox" name="weekdays" value={index + 1} defaultChecked={weekdays.includes(index + 1)} />{label}
        </label>)}
      </div>
      {(errors?.weekdays || errors?.["weekdays.0"]) && <p className="text-xs text-red-700">{errors.weekdays ?? errors["weekdays.0"]}</p>}
    </fieldset>
  </>;
}
