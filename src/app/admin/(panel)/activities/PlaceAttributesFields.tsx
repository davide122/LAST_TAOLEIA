"use client";

import { Field, inputClass } from "@/features/admin/ui";
import { LANGUAGES, LANGUAGE_NAMES } from "@/lib/i18n";
import { fieldsForKind, type PlaceAttributes, type PlaceKind } from "@/lib/place-kinds";

export function PlaceAttributesFields({ kind, values, onChange, error }: {
  kind: PlaceKind | null;
  values: PlaceAttributes;
  onChange: (key: string, value: PlaceAttributes[string] | undefined) => void;
  error: (key: string) => string | undefined;
}) {
  return Object.entries(fieldsForKind(kind)).map(([key, field]) => {
    if (key === "reservable") {
      return <div key={key} className="sm:col-span-2">
        <label className="flex items-center gap-2 text-sm font-medium">
          <input type="checkbox" checked={values.reservable === true} onChange={(e) => onChange(key, e.target.checked)} />
          Prenotazioni da Taoleia attive
        </label>
      </div>;
    }
    if (key.startsWith("booking_") && values.reservable !== true) return null;
    const value = values[key];
    const label = field.label.it;
    const fieldError = error(`attributes.${key}`);
    if (field.input === "localized") {
      const current = value && typeof value === "object" && !Array.isArray(value) ? value : {};
      const changeLanguage = (lang: typeof LANGUAGES[number], text: string) => {
        const updated = { ...current, [lang]: text || undefined };
        onChange(key, updated);
      };
      return <div key={key} className="space-y-2">
        <Field label={label} error={fieldError ?? error(`attributes.${key}.it`)}>
          <input className={inputClass} value={current.it ?? ""} maxLength={240} onChange={(e) => changeLanguage("it", e.target.value)} />
        </Field>
        <details className="text-sm text-lagoon-700">
          <summary className="cursor-pointer">Traduzioni</summary>
          <div className="mt-2 grid gap-2 sm:grid-cols-2">{LANGUAGES.slice(1).map((lang) => (
            <Field key={lang} label={LANGUAGE_NAMES[lang]} error={error(`attributes.${key}.${lang}`)}>
              <input className={inputClass} value={current[lang] ?? ""} maxLength={240} onChange={(e) => changeLanguage(lang, e.target.value)} />
            </Field>
          ))}</div>
        </details>
      </div>;
    }
    if (field.input === "multi") {
      const selected = Array.isArray(value) ? value : [];
      return <fieldset key={key} className="space-y-1">
        <legend className="text-sm font-medium">{label}</legend>
        {Object.entries(field.options ?? {}).map(([option, names]) => (
          <label key={option} className="mr-3 inline-flex items-center gap-1 text-sm">
            <input type="checkbox" checked={selected.includes(option)}
              onChange={(e) => onChange(key, e.target.checked ? [...selected, option] : selected.filter((item) => item !== option))} />
            {names.it}
          </label>
        ))}
        {fieldError && <p className="text-xs text-red-700">{fieldError}</p>}
      </fieldset>;
    }
    if (field.input === "boolean" || field.input === "select") {
      const options = field.input === "boolean" ? [["true", "Sì"], ["false", "No"]] :
        Object.entries(field.options ?? {}).map(([option, names]) => [option, names.it]);
      return <Field key={key} label={label} error={fieldError}>
        <select className={inputClass} value={value === undefined ? "" : String(value)} onChange={(e) => {
          const selected = e.target.value;
          onChange(key, !selected ? undefined : field.input === "boolean" ? selected === "true" : selected);
        }}>
          <option value="">Non specificato</option>
          {options.map(([option, title]) => <option key={option} value={option}>{title}</option>)}
        </select>
      </Field>;
    }
    return <Field key={key} label={label} error={fieldError}>
      <input className={inputClass} type={field.input} value={typeof value === "string" || typeof value === "number" ? value : ""}
        min={field.min} max={field.max} onChange={(e) => {
          const text = e.target.value;
          onChange(key, !text ? undefined : field.input === "number" ? Number(text) : text);
        }} />
    </Field>;
  });
}
