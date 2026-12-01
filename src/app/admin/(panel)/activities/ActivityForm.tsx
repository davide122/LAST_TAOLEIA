"use client";

import { useActionState, useState } from "react";
import { ActionMessage, SubmitButton } from "@/features/admin/forms";
import { initialState, type ActionState } from "@/features/admin/action-state";
import { Button, Field, inputClass, Panel } from "@/features/admin/ui";
import type { ActivityRecord } from "@/server/admin/activities";

type Values = Omit<ActivityRecord, "id">;
type TextKey = Exclude<keyof Values, "images">;

const EMPTY: Values = {
  name: "", category: null, email: null, address: null, phone_number: null, website: null, google_maps_url: null,
  description: null, audio_guide_text: null, menu: null, prices: null, opening_hours: null, ticket_info: null,
  offers: null, specialties: null, proposals: null, images: [],
};

export function ActivityForm({
  initial,
  categories,
  action,
}: {
  initial?: ActivityRecord;
  categories: string[];
  action: (prev: ActionState, form: FormData) => Promise<ActionState>;
}) {
  const [values, setValues] = useState<Values>(initial ?? EMPTY);
  const [state, formAction] = useActionState(action, initialState);
  const err = (k: string) => state.fieldErrors?.[k];

  const set = (key: TextKey) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setValues((v) => ({ ...v, [key]: e.target.value }));
  const text = (key: TextKey) => ({ value: values[key] ?? "", onChange: set(key), name: key, className: inputClass });

  const setImage = (i: number, patch: Partial<Values["images"][number]>) =>
    setValues((v) => ({
      ...v,
      images: v.images.map((img, j) =>
        j === i ? { ...img, ...patch } : patch.is_main ? { ...img, is_main: false } : img,
      ),
    }));

  return (
    <form action={formAction} className="space-y-6">
      <input type="hidden" name="payload" value={JSON.stringify(values)} />
      <ActionMessage state={state} />

      <Panel title="Informazioni principali">
        <div className="grid gap-4 md:grid-cols-2">
          <Field label="Nome *" error={err("name")} className="md:col-span-2">
            <input {...text("name")} required maxLength={255} />
          </Field>
          <Field label="Categoria" hint="Scegli dall'elenco o scrivine una nuova" error={err("category")}>
            <input {...text("category")} list="categories" maxLength={100} />
            <datalist id="categories">
              {categories.map((c) => (
                <option key={c} value={c} />
              ))}
            </datalist>
          </Field>
          <Field label="Email del referente" hint="Uso interno, non mostrata ai visitatori" error={err("email")}>
            <input {...text("email")} type="email" />
          </Field>
          <Field label="Indirizzo" error={err("address")}>
            <input {...text("address")} />
          </Field>
          <Field label="Telefono" error={err("phone_number")}>
            <input {...text("phone_number")} type="tel" maxLength={50} />
          </Field>
          <Field label="Sito web" error={err("website")}>
            <input {...text("website")} placeholder="https://…" />
          </Field>
          <Field label="Link Google Maps" hint="Serve per la mappa: usa un link che contenga le coordinate (con @lat,lng)" error={err("google_maps_url")}>
            <input {...text("google_maps_url")} placeholder="https://www.google.com/maps/place/…/@37.85,15.28,17z" />
          </Field>
        </div>
      </Panel>

      <Panel title="Racconto">
        <div className="grid gap-4">
          <Field label="Descrizione" hint="Mostrata nella scheda" error={err("description")}>
            <textarea {...text("description")} rows={5} />
          </Field>
          <Field label="Testo dell'audioguida" hint="Letto ad alta voce da Taoleia: frasi brevi, niente elenchi o simboli" error={err("audio_guide_text")}>
            <textarea {...text("audio_guide_text")} rows={6} />
          </Field>
        </div>
      </Panel>

      <Panel title="Dettagli pratici">
        <div className="grid gap-4 md:grid-cols-2">
          <Field label="Orari"><textarea {...text("opening_hours")} rows={3} /></Field>
          <Field label="Biglietti"><textarea {...text("ticket_info")} rows={3} /></Field>
          <Field label="Prezzi"><textarea {...text("prices")} rows={3} /></Field>
          <Field label="Menu"><textarea {...text("menu")} rows={3} /></Field>
          <Field label="Specialità"><textarea {...text("specialties")} rows={3} /></Field>
          <Field label="Offerte"><textarea {...text("offers")} rows={3} /></Field>
          <Field label="Proposte" hint="Usate nella ricerca dell'assistente, non mostrate nella scheda" className="md:col-span-2">
            <textarea {...text("proposals")} rows={3} />
          </Field>
        </div>
      </Panel>

      <Panel
        title={`Immagini (${values.images.length})`}
        actions={
          <Button
            size="sm"
            variant="ghost"
            onClick={() => setValues((v) => ({ ...v, images: [...v.images, { url: "", description: null, is_main: v.images.length === 0 }] }))}
          >
            Aggiungi immagine
          </Button>
        }
      >
        {values.images.length === 0 ? (
          <p className="text-sm text-lagoon-700/60">Nessuna immagine. Le schede con foto vengono aperte molto più volentieri.</p>
        ) : (
          <ul className="space-y-3">
            {values.images.map((img, i) => (
              <li key={i} className="flex flex-wrap items-start gap-3 rounded-xl bg-sand-50 p-3">
                {img.url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={img.url} alt="" className="size-20 rounded-lg object-cover" />
                ) : (
                  <span className="size-20 rounded-lg bg-sand-200" />
                )}
                <div className="grid min-w-64 flex-1 gap-2">
                  <Field label="URL" error={err(`images.${i}.url`)}>
                    <input value={img.url} onChange={(e) => setImage(i, { url: e.target.value })} className={inputClass} placeholder="https://…" />
                  </Field>
                  <input
                    value={img.description ?? ""}
                    onChange={(e) => setImage(i, { description: e.target.value })}
                    className={inputClass}
                    placeholder="Descrizione (testo alternativo per l'accessibilità)"
                  />
                </div>
                <div className="flex flex-col items-end gap-2">
                  <label className="flex items-center gap-2 text-sm">
                    <input type="radio" name="main-image" checked={img.is_main} onChange={() => setImage(i, { is_main: true })} />
                    Principale
                  </label>
                  <div className="flex gap-1">
                    <Button size="sm" variant="ghost" disabled={i === 0} aria-label="Sposta su" onClick={() => setValues((v) => ({ ...v, images: move(v.images, i, i - 1) }))}>↑</Button>
                    <Button size="sm" variant="ghost" disabled={i === values.images.length - 1} aria-label="Sposta giù" onClick={() => setValues((v) => ({ ...v, images: move(v.images, i, i + 1) }))}>↓</Button>
                    <Button size="sm" variant="danger" onClick={() => setValues((v) => ({ ...v, images: v.images.filter((_, j) => j !== i) }))}>Rimuovi</Button>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Panel>

      <div className="sticky bottom-4 flex justify-end">
        <div className="rounded-2xl bg-white/90 p-2 shadow-lg ring-1 ring-lagoon-900/10 backdrop-blur">
          <SubmitButton variant="accent">{initial ? "Salva modifiche" : "Crea attività"}</SubmitButton>
        </div>
      </div>
    </form>
  );
}

function move<T>(list: T[], from: number, to: number): T[] {
  const next = [...list];
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item!);
  return next;
}
