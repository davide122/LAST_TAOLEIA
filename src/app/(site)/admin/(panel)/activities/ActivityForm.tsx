"use client";

import { useActionState, useState } from "react";
import { ActionMessage } from "@/features/admin/forms";
import { initialState, type ActionState } from "@/features/admin/action-state";
import { Button, Field, inputClass, Panel } from "@/features/admin/ui";
import { ActivityPreview } from "@/features/admin/ActivityPreview";
import { useUnsavedChanges } from "@/features/admin/unsaved";
import { imageUrl } from "@/lib/image-url";
import { guessPlaceKind, isCommercialPlace, PLACE_KINDS, placeFacts, standardFields, usesStandardField, type PlaceKind } from "@/lib/place-kinds";
import { PlaceAttributesFields } from "./PlaceAttributesFields";
import { ImageUpload } from "./ImageUpload";
import type { ActivityCard } from "@/lib/types";
import { PaymentFields, type PaymentValues } from "./PaymentForm";
import type { ActivityRecord } from "@/server/admin/activities";

type Values = Omit<ActivityRecord, "id" | "updated_at" | "published">;
type TextKey = Exclude<keyof Values, "images" | "kind" | "attributes">;

const EMPTY: Values = {
  name: "", category: null, email: null, address: null, phone_number: null, website: null, google_maps_url: null,
  description: null, audio_guide_text: null, menu: null, prices: null, opening_hours: null, ticket_info: null,
  offers: null, specialties: null, proposals: null, kind: null, attributes: {}, images: [],
};

export function ActivityForm({
  initial,
  categories,
  action,
  uploadsEnabled,
  paymentDefaults,
  prefill,
}: {
  initial?: ActivityRecord;
  paymentDefaults: { today: string; defaultEnd: string; staff: boolean; hasActivePayment?: boolean };
  prefill?: Pick<Values, "name" | "kind">;
  categories: string[];
  uploadsEnabled: boolean;
  action: (prev: ActionState, form: FormData) => Promise<ActionState>;
}) {
  const [uploading, setUploading] = useState(false);
  const [values, setValues] = useState<Values>(initial ?? { ...EMPTY, ...prefill });
  const [saved, setSaved] = useState(() => JSON.stringify(initial ?? { ...EMPTY, ...prefill }));
  const revision = initial?.updated_at;
  const [lastRevision, setLastRevision] = useState(revision);
  if (revision !== lastRevision && initial) {
    setLastRevision(revision);
    setValues(initial);
    setSaved(JSON.stringify(initial));
  }
  const needsPayment = isCommercialPlace(values.kind, values.attributes)
    && (!initial || (!isCommercialPlace(initial.kind, initial.attributes) && !paymentDefaults.hasActivePayment));
  const [payment, setPayment] = useState<PaymentValues>(() => ({
    amount: "", plan: "", notes: "", paid_at: paymentDefaults.today,
    period_start: paymentDefaults.today, period_end: paymentDefaults.defaultEnd,
  }));
  const serialized = JSON.stringify(values);
  const [state, formAction, pending] = useActionState(async (previous: ActionState, form: FormData) => {
    const outcome = await action(previous, form);
    if (outcome.ok) setSaved(String(form.get("payload")));
    return outcome;
  }, initialState);
  const dirty = saved !== serialized;
  useUnsavedChanges(dirty);
  const suggested = !values.kind && guessPlaceKind(values.category);
  const card: ActivityCard = {
    id: initial?.id ?? 0, name: values.name, category: values.category, description: values.description,
    kind: values.kind, facts: placeFacts(values.kind, values.attributes, "it"), reservable: values.attributes.reservable === true,
    address: values.address, phone: values.phone_number, website: values.website, mapsUrl: values.google_maps_url,
    menu: usesStandardField(values.kind, "menu") ? values.menu : null, prices: usesStandardField(values.kind, "prices") ? values.prices : null, openingHours: usesStandardField(values.kind, "opening_hours") ? values.opening_hours : null, ticketInfo: usesStandardField(values.kind, "ticket_info") ? values.ticket_info : null,
    offers: usesStandardField(values.kind, "offers") ? values.offers : null, specialties: usesStandardField(values.kind, "specialties") ? values.specialties : null, audioGuideText: values.audio_guide_text,
    images: [...values.images].sort((a, b) => Number(b.is_main) - Number(a.is_main))
      .filter((image) => image.url).map((image) => ({ url: image.url, alt: image.description })),
    lang: "it",
  };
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
    <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(16rem,0.55fr)]">
      <form action={formAction} onSubmit={(event) => { if (uploading) event.preventDefault(); }}>
        <input type="hidden" name="payload" value={serialized} />
        <fieldset disabled={pending} className="min-w-0 space-y-6">
          <ActionMessage state={state} />

          <div id="info" className="scroll-mt-4">
            <Panel title="Info">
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
                <Field label="Tipo di luogo" hint={suggested ? `Suggerito dalla categoria: ${PLACE_KINDS[suggested].label.it}` : undefined} error={err("kind")}>
                  <select className={inputClass} required={!initial || initial.kind !== null} value={values.kind ?? ""} onChange={(event) => {
                    const kind = (event.target.value || null) as PlaceKind | null;
                    setValues((v) => ({ ...v, kind }));
                  }}>
                    <option value="">{initial?.kind === null ? "Da classificare" : "Scegli un tipo"}</option>
                    {Object.entries(PLACE_KINDS).filter(([, info]) => !prefill || info.commercial).map(([kind, info]) => <option key={kind} value={kind}>{info.label.it}</option>)}
                  </select>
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
          </div>

          <div id="contenuti" className="scroll-mt-4">
            <Panel title="Contenuti">
              <div className="grid gap-4">
                <Field label="Descrizione" hint="Mostrata nella scheda" error={err("description")}>
                  <textarea {...text("description")} rows={5} />
                </Field>
                <Field label="Testo dell'audioguida" hint="Letto ad alta voce da Taoleia: frasi brevi, niente elenchi o simboli" error={err("audio_guide_text")}>
                  <textarea {...text("audio_guide_text")} rows={6} />
                </Field>
              </div>
            </Panel>
          </div>

          <div id="dettagli" className="scroll-mt-4">
            <Panel title="Dettagli pratici">
              <div className="grid gap-4 md:grid-cols-2">
                {(Object.keys(standardFields) as (keyof typeof standardFields)[]).filter((key) => usesStandardField(values.kind, key)).map((key) => (
                  <Field key={key} label={standardFields[key]} error={err(key)}><textarea {...text(key)} rows={3} /></Field>
                ))}
                <PlaceAttributesFields kind={values.kind} values={values.attributes} error={err} onChange={(key, value) => {
                  setValues((current) => {
                    const attributes = { ...current.attributes };
                    if (value === undefined) delete attributes[key];
                    else attributes[key] = value;
                    return { ...current, attributes };
                  });
                }} />
                <Field label="Proposte" hint="Usate nella ricerca dell'assistente, non mostrate nella scheda" className="md:col-span-2">
                  <textarea {...text("proposals")} rows={3} />
                </Field>
              </div>
            </Panel>
          </div>

          <div id="immagini" className="scroll-mt-4"><Panel
            title={`Immagini (${values.images.length})`}
            actions={
              <Button
                size="sm"
                variant="ghost"
                disabled={uploading || values.images.length >= 30}
                onClick={() => setValues((v) => ({ ...v, images: [...v.images, { url: "", cloudinary_public_id: null, thumbnail_url: null, description: null, is_main: v.images.length === 0 }] }))}
              >
                Aggiungi da URL
              </Button>
            }
          >
            <ImageUpload activityId={initial?.id} enabled={uploadsEnabled} remaining={30 - values.images.length}
              onBusy={setUploading} onUploaded={(image) => setValues((v) => ({
                ...v, images: [...v.images, { ...image, thumbnail_url: null, description: null, is_main: v.images.length === 0 }],
              }))} />
            {values.images.length === 0 ? (
              <p className="text-sm text-lagoon-700/60">Nessuna immagine.</p>
            ) : (
              <ul className="space-y-3">
                {values.images.map((img, i) => (
                  <li key={i} className="flex flex-wrap items-start gap-3 rounded-xl bg-sand-50 p-3">
                    {img.url ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={imageUrl(img.url, { w: 160, h: 160 })} alt="" className="size-20 rounded-lg object-cover" />
                    ) : (
                      <span className="size-20 rounded-lg bg-sand-200" />
                    )}
                    <div className="grid min-w-0 flex-1 basis-52 gap-2">
                      {!img.cloudinary_public_id && <Field label="URL" error={err(`images.${i}.url`)}>
                        <input value={img.url} onChange={(e) => setImage(i, { url: e.target.value })} className={inputClass} placeholder="https://…" />
                      </Field>}
                      {!img.cloudinary_public_id && <Field label="URL miniatura" hint="Facoltativo. Usato negli elenchi e sulla mappa." error={err(`images.${i}.thumbnail_url`)}>
                        <input type="url" value={img.thumbnail_url ?? ""} onChange={(e) => setImage(i, { thumbnail_url: e.target.value })} className={inputClass} placeholder="https://…" />
                      </Field>}
                      <Field label="Testo alternativo *" error={err(`images.${i}.description`)}>
                        <input required maxLength={500} value={img.description ?? ""}
                          onChange={(e) => setImage(i, { description: e.target.value })}
                          className={inputClass} placeholder="Descrivi brevemente quello che si vede" />
                      </Field>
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
          </Panel></div>

          {needsPayment && <Panel title="Pagamento per l’inserimento in guida">
            {paymentDefaults.staff && <p className="mb-3 text-sm text-lagoon-700">L’amministratore verificherà il pagamento dopo il salvataggio.</p>}
            <PaymentFields values={payment} requiredDetails errors={state.fieldErrors}
              onChange={(name, value) => setPayment((current) => ({ ...current, [name]: value }))} />
          </Panel>}

          <div className="sticky bottom-2 z-10 flex justify-end sm:bottom-4">
            <div className="flex items-center gap-3 rounded-2xl bg-white/90 p-2 shadow-lg ring-1 ring-lagoon-900/10 backdrop-blur">
              {dirty && <span className="text-xs text-amber-900">Modifiche da salvare</span>}
              <Button type="submit" disabled={uploading} variant="accent">{initial ? "Salva modifiche" : "Crea attività"}</Button>
            </div>
          </div>
        </fieldset>
      </form>
      <ActivityPreview card={card} />
    </div>
  );
}

function move<T>(list: T[], from: number, to: number): T[] {
  const next = [...list];
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item!);
  return next;
}
