"use client";

import { useUnsavedChanges } from "@/features/admin/unsaved";
import { useActionState, useRef, useState } from "react";
import { askConfirm } from "@/features/admin/confirm";
import { usesStandardField, type PlaceKind } from "@/lib/place-kinds";
import { LANGUAGE_NAMES, type Lang } from "@/lib/i18n";
import { ActionMessage, SubmitButton } from "@/features/admin/forms";
import { initialState } from "@/features/admin/action-state";
import { Field, formatDate, inputClass, Panel } from "@/features/admin/ui";
import type { TranslatedField, Translation } from "@/server/admin/activities";
import { autoTranslateAction, saveTranslationAction } from "./actions";

const TARGETS: Lang[] = ["en", "fr", "es", "de"];
const LABELS = { name: "Nome", description: "Descrizione", audio_guide_text: "Audioguida", menu: "Menu", prices: "Prezzi" } as const;

export function TranslationsPanel({
  activityId,
  kind,
  translations,
}: {
  activityId: number;
  kind: PlaceKind | null;
  translations: Partial<Record<Lang, Translation>>;
}) {
  const [lang, setLang] = useState<Lang>("en");
  const [draft, setDraft] = useState<Partial<Record<TranslatedField, string>>>({});
  const current = translations[lang];
  const dirty = Object.entries(draft).some(([field, value]) => value !== (current?.[field as TranslatedField] ?? ""));
  useUnsavedChanges(dirty);
  const [autoState, autoAction, translating] = useActionState(async (previous: typeof initialState) => {
    const outcome = await autoTranslateAction(activityId, previous);
    if (outcome.ok) setDraft({});
    return outcome;
  }, initialState);
  const [saveState, saveAction, saving] = useActionState(async (previous: typeof initialState, data: FormData) => {
    const outcome = await saveTranslationAction(activityId, previous, data);
    if (outcome.ok) setDraft({});
    return outcome;
  }, initialState);
  const approved = useRef(false);
  async function discardDraft() {
    return !dirty || askConfirm("Vuoi perdere le modifiche alla traduzione?");
  }
  const field = (name: TranslatedField) => ({
    name, className: inputClass, value: draft[name] ?? current?.[name] ?? "",
    onChange: (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
      const value = event.target.value;
      setDraft((draft) => ({ ...draft, [name]: value }));
    },
  });

  return (
    <Panel title="Traduzioni">
      <form action={autoAction} className="mb-4 space-y-2" onSubmit={(event) => {
        if (approved.current) {
          approved.current = false;
          return;
        }
        event.preventDefault();
        const form = event.currentTarget;
        void (async () => {
          if (!(await discardDraft()) || !(await askConfirm("Sostituire le traduzioni esistenti?"))) return;
          approved.current = true;
          form.requestSubmit();
        })();
      }}>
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
            disabled={saving || translating}
            onClick={async () => {
              if (l === lang || !(await discardDraft())) return;
              setDraft({});
              setLang(l);
            }}
            className={`flex-1 rounded-lg py-1.5 text-sm transition ${lang === l ? "bg-white font-medium shadow-sm" : "text-lagoon-700/70"}`}
          >
            {l.toUpperCase()}
            {!translations[l] && <span className="ml-1 text-amber-600" aria-label="mancante">•</span>}
          </button>
        ))}
      </div>

      <form key={`${lang}-${current?.updated_at ?? "new"}`} action={saveAction} className="space-y-3">
        <fieldset disabled={saving || translating} className="space-y-3">
          <input type="hidden" name="lang" value={lang} />
          <p className="text-xs text-lagoon-700/60">
            {LANGUAGE_NAMES[lang]} · {current ? `aggiornata ${formatDate(current.updated_at)}` : "non ancora tradotta: la scheda usa l'italiano"}
          </p>
          {(Object.keys(LABELS) as TranslatedField[]).map((fieldName) => {
            if ((fieldName === "menu" || fieldName === "prices") && !usesStandardField(kind, fieldName)) {
              return <input key={fieldName} type="hidden" name={fieldName} value={current?.[fieldName] ?? ""} />;
            }
            return (
              <Field key={fieldName} label={LABELS[fieldName]}>
                {fieldName === "name" ? (
                  <input {...field(fieldName)} maxLength={255} />
                ) : (
                  <textarea {...field(fieldName)} rows={fieldName === "description" || fieldName === "audio_guide_text" ? 5 : 2} maxLength={20_000} />
                )}
              </Field>
            );
          })}
          <div className="sticky bottom-2 z-10 flex justify-end sm:bottom-4">
            <SubmitButton>Salva {lang.toUpperCase()}</SubmitButton>
          </div>
        </fieldset>
        <ActionMessage state={saveState} />
      </form>
    </Panel>
  );
}
