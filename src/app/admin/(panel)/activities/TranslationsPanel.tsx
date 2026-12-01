"use client";

import { useActionState, useState } from "react";
import { LANGUAGE_NAMES, type Lang } from "@/lib/i18n";
import { ActionMessage, SubmitButton } from "@/features/admin/forms";
import { initialState } from "@/features/admin/action-state";
import { Field, formatDate, inputClass, Panel } from "@/features/admin/ui";
import type { Translation } from "@/server/admin/activities";
import { autoTranslateAction, saveTranslationAction } from "./actions";

const TARGETS: Lang[] = ["en", "fr", "es", "de"];
const LABELS = { name: "Nome", description: "Descrizione", audio_guide_text: "Audioguida", menu: "Menu", prices: "Prezzi" } as const;

export function TranslationsPanel({
  activityId,
  translations,
}: {
  activityId: number;
  translations: Partial<Record<Lang, Translation>>;
}) {
  const [lang, setLang] = useState<Lang>("en");
  const [autoState, autoAction] = useActionState(autoTranslateAction.bind(null, activityId), initialState);
  const [saveState, saveAction] = useActionState(saveTranslationAction.bind(null, activityId), initialState);
  const current = translations[lang];

  return (
    <Panel title="Traduzioni">
      <form action={autoAction} className="mb-4 space-y-2">
        <p className="text-sm text-lagoon-700/70">
          Genera le quattro lingue dal testo italiano <strong>salvato</strong>. Sovrascrive le traduzioni esistenti.
        </p>
        <SubmitButton variant="accent" pendingLabel="Traduzione in corso…">Traduci con l&apos;AI</SubmitButton>
        <ActionMessage state={autoState} />
      </form>

      <div role="tablist" className="mb-4 flex gap-1 rounded-xl bg-sand-100 p-1">
        {TARGETS.map((l) => (
          <button
            key={l}
            type="button"
            role="tab"
            aria-selected={lang === l}
            onClick={() => setLang(l)}
            className={`flex-1 rounded-lg py-1.5 text-sm transition ${lang === l ? "bg-white font-medium shadow-sm" : "text-lagoon-700/70"}`}
          >
            {l.toUpperCase()}
            {!translations[l] && <span className="ml-1 text-amber-600" aria-label="mancante">•</span>}
          </button>
        ))}
      </div>

      <form key={`${lang}-${current?.updated_at ?? "new"}`} action={saveAction} className="space-y-3">
        <input type="hidden" name="lang" value={lang} />
        <p className="text-xs text-lagoon-700/60">
          {LANGUAGE_NAMES[lang]} · {current ? `aggiornata ${formatDate(current.updated_at)}` : "non ancora tradotta: la scheda usa l'italiano"}
        </p>
        {(Object.keys(LABELS) as (keyof typeof LABELS)[]).map((f) => (
          <Field key={f} label={LABELS[f]}>
            {f === "name" ? (
              <input name={f} defaultValue={current?.[f] ?? ""} className={inputClass} />
            ) : (
              <textarea name={f} defaultValue={current?.[f] ?? ""} rows={f === "description" || f === "audio_guide_text" ? 5 : 2} className={inputClass} />
            )}
          </Field>
        ))}
        <SubmitButton>Salva {lang.toUpperCase()}</SubmitButton>
        <ActionMessage state={saveState} />
      </form>
    </Panel>
  );
}
