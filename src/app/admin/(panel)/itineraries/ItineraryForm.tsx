"use client";

import dynamic from "next/dynamic";
import { useActionState, useMemo, useRef, useState } from "react";
import { ActionMessage, SubmitButton } from "@/features/admin/forms";
import { useUnsavedChanges } from "@/features/admin/unsaved";
import { askConfirm } from "@/features/admin/confirm";
import { initialState, type ActionState } from "@/features/admin/action-state";
import { Button, Field, inputClass, Panel } from "@/features/admin/ui";
import { ItineraryCard } from "@/features/itinerary/ItineraryCard";
import { ITINERARY } from "@/lib/i18n";
import { difficulties, euro, safeHttpUrl } from "@/lib/itinerary";
import type { ItineraryInput, ItineraryPlace, ItineraryStopInput } from "@/lib/itinerary-input";
import { stopCoordinates, toVisitorItinerary, toVisitorStop } from "@/lib/itinerary-visitor";
import { BuilderLibrary } from "./BuilderLibrary";
import { StopEditor } from "./StopEditor";
import { useBuilderDrag } from "./BuilderDrag";
import { assignPositions, blankStop, insertStop, inspectStops, type DraftStop, type DragItem, type DropTarget } from "./builder-model";

const BuilderMap = dynamic(() => import("./BuilderMap"), {
  ssr: false,
  loading: () => <div className="h-56 rounded-2xl bg-sand-100" aria-label="Caricamento mappa" aria-busy="true" />,
});

const emptyHeader: Omit<ItineraryInput, "stops"> = {
  title: "", description: null, days: 1, day_titles: [], cover_image: null, published: false, audience: null,
  duration_label: null, best_time: null, difficulty: null, notes: null,
};

type SaveState = ActionState & { stopKeys?: string[] };
type Removal = { entry: DraftStop; nextKey?: string };
const copy = ITINERARY.it;

export function ItineraryForm({ initial, places, action }: {
  initial?: ItineraryInput & { id: number };
  places: ItineraryPlace[];
  action: (prev: ActionState, form: FormData) => Promise<ActionState>;
}) {
  const { stops: initialStops = [], id, ...header } = initial ?? { ...emptyHeader, id: 0, stops: [] };
  const [v, setV] = useState(header);
  const [entries, setEntries] = useState<DraftStop[]>(() => initialStops.map((stop, index) => ({ key: `initial-${index}`, stop })));
  const [detailsOpen, setDetailsOpen] = useState(!initial);
  const [expanded, setExpanded] = useState<string>();
  const [selectedDay, setSelectedDay] = useState(0);
  const [libraryOpen, setLibraryOpen] = useState(!initial);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [swapKey, setSwapKey] = useState<string>();
  const [removed, setRemoved] = useState<Removal>();
  const [notice, setNotice] = useState("");
  const libraryRef = useRef<HTMLElement>(null);
  const mapRef = useRef<HTMLElement>(null);
  const previewRef = useRef<HTMLElement>(null);
  const sequence = useRef(0);

  const placeById = useMemo(() => new Map(places.map((place) => [place.id, place])), [places]);
  const stats = useMemo(() => inspectStops(entries, placeById), [entries, placeById]);
  const days = Array.from({ length: v.days }, (_, day) => v.day_titles[day] ?? null);
  const photos = [...new Set(entries.flatMap(({ stop }) => {
    const place = placeById.get(stop.activity_id ?? 0);
    return place?.photos ?? (place?.image ? [place.image] : []);
  }).filter((url) => url.length <= 255 && safeHttpUrl(url)))];
  const preview = toVisitorItinerary({ ...v, title: v.title || "Nuovo itinerario" }, id, entries.flatMap(({ stop }) => {
    const place = placeById.get(stop.activity_id ?? 0);
    if (place && !place.published) return [];
    return [toVisitorStop({ ...stop, title: stop.title.trim() || "Tappa senza titolo" }, place)];
  }));

  const payload = JSON.stringify({ ...v, stops: assignPositions(entries) });
  const [saved, setSaved] = useState(payload);
  const dirty = saved !== payload;
  useUnsavedChanges(dirty);
  const [state, formAction] = useActionState<SaveState, FormData>(async (previous, data) => {
    const stopKeys = entries.map(({ key }) => key);
    const outcome = await action(previous, data);
    if (outcome.ok) setSaved(String(data.get("payload")));
    if (outcome.fieldErrors && Object.keys(outcome.fieldErrors).some((field) => !field.startsWith("stops"))) setDetailsOpen(true);
    return { ...outcome, stopKeys };
  }, initialState);
  const error = (field: string) => state.fieldErrors?.[field];
  const full = entries.length >= 100;

  function patch(values: Partial<typeof v>) {
    setV((previous) => ({ ...previous, ...values }));
  }

  function updateStop(key: string, values: Partial<ItineraryStopInput>) {
    setEntries((previous) => previous.map((entry) => entry.key === key ? { ...entry, stop: { ...entry.stop, ...values } } : entry));
  }

  function scrollTo(ref: typeof libraryRef) {
    requestAnimationFrame(() => ref.current?.scrollIntoView({ block: "nearest", behavior: "smooth" }));
  }

  function addStop(stop: ItineraryStopInput, target: DropTarget, open = false) {
    if (full) return;
    const entry = { key: `new-${++sequence.current}`, stop };
    setEntries((previous) => previous.length < 100 ? insertStop(previous, entry, target) : previous);
    setSelectedDay(target.day);
    if (open) {
      setExpanded(entry.key);
      requestAnimationFrame(() => {
        const card = document.getElementById(`draft-${entry.key}`);
        card?.scrollIntoView({ block: "nearest", behavior: "smooth" });
        card?.querySelector("input")?.focus({ preventScroll: true });
      });
    }
    setNotice(`${stop.title || "Tappa libera"} aggiunta al giorno ${target.day + 1}.`);
  }

  function moveStop(key: string, target: DropTarget) {
    if (key === target.key) return;
    const entry = entries.find((item) => item.key === key);
    if (!entry) return;
    setEntries((previous) => insertStop(previous, entry, target));
    setSelectedDay(target.day);
    setNotice(`${entry.stop.title || "Tappa"} spostata nel giorno ${target.day + 1}.`);
  }

  function addPlace(place: ItineraryPlace, target: DropTarget) {
    addStop({ ...blankStop, title: place.name, activity_id: place.id }, target);
  }

  function drop(item: DragItem, target: DropTarget, keyboard: boolean) {
    if (item.kind === "stop") {
      moveStop(item.key, target);
      if (keyboard) requestAnimationFrame(() =>
        document.getElementById(`draft-${item.key}`)?.querySelector<HTMLButtonElement>("[data-drag-handle]")?.focus());
    } else {
      const place = placeById.get(item.id);
      if (place && !swapKey) addPlace(place, target);
    }
  }

  const drag = useBuilderDrag(drop, (item) => {
    const source = item.kind === "stop" ? entries.find(({ key }) => key === item.key) : undefined;
    const day = source?.stop.day_index ?? selectedDay;
    const sourceIndex = source ? entries.filter(({ stop }) => stop.day_index === day).indexOf(source) : -1;
    const available = days.map((_, dayIndex) => entries
      .filter(({ key, stop }) => stop.day_index === dayIndex && key !== source?.key).map(({ key }) => key));
    return { day, days: available, index: sourceIndex < 0 ? available[day].length : sourceIndex };
  });
  const swapping = entries.find(({ key }) => key === swapKey);

  function choosePlace(place: ItineraryPlace) {
    if (!swapping) {
      addPlace(place, { day: selectedDay });
      return;
    }
    updateStop(swapping.key, {
      title: place.name, activity_id: place.id, activity_link_manual: true,
      address: null, latitude: null, longitude: null, image_url: null, link_url: null,
    });
    setSwapKey(undefined);
    setNotice(`Attività collegata: ${place.name}.`);
  }

  function removeStop(entry: DraftStop, nextKey?: string) {
    setRemoved({ entry, nextKey });
    setEntries((previous) => previous.filter(({ key }) => key !== entry.key));
    if (swapKey === entry.key) setSwapKey(undefined);
    if (expanded === entry.key) setExpanded(undefined);
  }

  function undoRemoval() {
    if (!removed || full) return;
    const { entry, nextKey } = removed;
    setEntries((previous) => insertStop(previous, entry, {
      day: entry.stop.day_index, key: previous.find(({ key, stop }) => key === nextKey && stop.day_index === entry.stop.day_index)?.key,
    }));
    setRemoved(undefined);
    setNotice("Tappa ripristinata.");
  }

  async function removeDay(day: number) {
    const dayEntries = entries.filter(({ stop }) => stop.day_index === day);
    if (dayEntries.length && !(await askConfirm(`Rimuovere il giorno ${day + 1} e le sue ${dayEntries.length} tappe?`))) return;
    patch({ days: v.days - 1, day_titles: days.filter((_, index) => index !== day) });
    setEntries(entries.flatMap(({ key, stop }) => stop.day_index === day ? []
      : [{ key, stop: { ...stop, day_index: stop.day_index > day ? stop.day_index - 1 : stop.day_index } }]));
    if (dayEntries.some(({ key }) => key === swapKey)) setSwapKey(undefined);
    if (removed?.entry.stop.day_index === day) setRemoved(undefined);
    else if (removed && removed.entry.stop.day_index > day) {
      setRemoved({ ...removed, entry: { ...removed.entry, stop: { ...removed.entry.stop, day_index: removed.entry.stop.day_index - 1 } } });
    }
    setSelectedDay(selectedDay > day ? selectedDay - 1 : Math.min(selectedDay, v.days - 2));
  }

  return (
    <form action={formAction} className="space-y-5" {...drag.zone}>
      <input type="hidden" name="payload" value={payload} />
      <ActionMessage state={state} />
      {error("stops") && <p className="text-sm text-red-700">{error("stops")}</p>}
      <Panel className="space-y-4">
        <div className="flex flex-wrap items-end gap-3">
          <Field label="Titolo dell’itinerario" error={error("title")} className="min-w-52 flex-1">
            <input value={v.title} onChange={(event) => patch({ title: event.target.value })} required minLength={2} maxLength={255} className={inputClass} />
          </Field>
          <label className="flex min-h-10 items-center gap-2 rounded-xl bg-sand-100 px-3 text-sm font-medium">
            <input type="checkbox" checked={v.published} onChange={(event) => patch({ published: event.target.checked })} />
            Pubblica su mappa e assistente
          </label>
          <Button variant="ghost" aria-expanded={detailsOpen} aria-controls="itinerary-details" onClick={() => setDetailsOpen(!detailsOpen)}>
            {detailsOpen ? "Chiudi dettagli" : "Modifica dettagli"}
          </Button>
        </div>
        <div id="itinerary-details" hidden={!detailsOpen} className="grid gap-3 border-t border-sand-200 pt-4 sm:grid-cols-2 lg:grid-cols-3">
          <Field label="Pubblico" hint="Ad esempio famiglie o coppie" error={error("audience")}>
            <input maxLength={120} value={v.audience ?? ""} onChange={(event) => patch({ audience: event.target.value })} className={inputClass} />
          </Field>
          <Field label="Durata da mostrare" hint="Ad esempio mezza giornata" error={error("duration_label")}>
            <input maxLength={120} value={v.duration_label ?? ""} onChange={(event) => patch({ duration_label: event.target.value })} className={inputClass} />
          </Field>
          <Field label="Momento ideale" error={error("best_time")}>
            <input maxLength={120} placeholder="Ad esempio al tramonto" value={v.best_time ?? ""} onChange={(event) => patch({ best_time: event.target.value })} className={inputClass} />
          </Field>
          <Field label="Difficoltà" error={error("difficulty")}>
            <select className={inputClass} value={v.difficulty ?? ""} onChange={(event) => patch({ difficulty: (event.target.value || null) as ItineraryInput["difficulty"] })}>
              <option value="">Da indicare</option>
              {difficulties.map((difficulty) => <option value={difficulty} key={difficulty}>{copy.difficulty[difficulty]}</option>)}
            </select>
          </Field>
          <Field label="Immagine di copertina (URL)" error={error("cover_image")} className="lg:col-span-2">
            <input value={v.cover_image ?? ""} maxLength={255} onChange={(event) => patch({ cover_image: event.target.value })} className={inputClass} />
          </Field>
          {photos.length > 0 && <fieldset className="sm:col-span-2 lg:col-span-3">
            <legend className="mb-1 text-sm font-medium">Scegli una foto dalle attività collegate</legend>
            <div className="flex flex-wrap gap-2">
              {photos.map((url, index) =>
                <button key={url} type="button" className="overflow-hidden rounded-xl ring-1 ring-lagoon-900/15 aria-pressed:ring-2 aria-pressed:ring-terracotta-700"
                  aria-label={`Usa foto ${index + 1} come copertina`} aria-pressed={v.cover_image === url} onClick={() => patch({ cover_image: url })}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={url} alt="" loading="lazy" className="h-12 w-18 bg-sand-200 object-cover" />
                </button>)}
            </div>
          </fieldset>}
          <Field label="Descrizione" error={error("description")} className="lg:col-span-2">
            <textarea maxLength={5000} value={v.description ?? ""} onChange={(event) => patch({ description: event.target.value })} rows={2} className={inputClass} />
          </Field>
          <Field label="Note per il visitatore" error={error("notes")}>
            <textarea maxLength={5000} value={v.notes ?? ""} onChange={(event) => patch({ notes: event.target.value })} rows={2} className={inputClass} />
          </Field>
        </div>
      </Panel>

      <section aria-label="Riepilogo itinerario" className="rounded-2xl border border-sand-200 bg-sand-50 px-4 py-3">
        <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div><dt className="text-xs text-lagoon-700">Tappe</dt><dd className="font-display text-xl">{entries.length}</dd></div>
          <div><dt className="text-xs text-lagoon-700">Stima a persona</dt><dd className="font-display text-xl">
            {stats.price.total === null ? "—" : euro(stats.price.total, "it")}
            {stats.price.incomplete && <span className="ml-1 inline-block font-sans text-xs text-lagoon-700">+ voci non indicate</span>}
          </dd></div>
          <div><dt className="text-xs text-lagoon-700">A piedi</dt><dd className="font-display text-xl">{copy.minutes(stats.walking)}</dd></div>
          <div><dt className="text-xs text-lagoon-700">Avvisi</dt><dd className="font-display text-xl">{stats.warnings.length}</dd></div>
        </dl>
        {stats.warnings.length > 0 && <details className="mt-2 border-t border-sand-200 pt-2 text-sm text-amber-900">
          <summary className="w-fit cursor-pointer font-medium">Vedi gli avvisi</summary>
          <ul className="mt-2 list-disc space-y-1 pl-5">{stats.warnings.map((warning) => <li key={warning} className="wrap-anywhere">{warning}</li>)}</ul>
        </details>}
      </section>

      <div className="flex gap-2 xl:hidden">
        <Button variant="ghost" aria-expanded={libraryOpen} aria-controls="itinerary-library" onClick={() => setLibraryOpen(!libraryOpen)}>
          {libraryOpen ? "Chiudi attività" : "Mostra attività"}
        </Button>
        <Button variant="ghost" aria-expanded={previewOpen} aria-controls="itinerary-preview" onClick={() => {
          setPreviewOpen(!previewOpen);
          if (!previewOpen) scrollTo(previewRef);
        }}>{previewOpen ? "Chiudi anteprima" : "Anteprima visitatore"}</Button>
      </div>

      <div className="grid items-start gap-4 xl:grid-cols-[minmax(13rem,0.88fr)_minmax(20rem,1.52fr)_minmax(16rem,1.02fr)]">
        <aside id="itinerary-library" ref={libraryRef} className={`${libraryOpen ? "" : "hidden"} min-w-0 scroll-m-4 xl:block`}>
          <Panel title="Libreria attività" className="p-3.5">
            <BuilderLibrary places={places} days={days} day={selectedDay} onDay={setSelectedDay} onAdd={choosePlace}
              onFree={(title) => addStop({ ...blankStop, title }, { day: selectedDay }, true)}
              swap={swapping && (swapping.stop.title || "tappa libera")} onCancelSwap={() => setSwapKey(undefined)}
              dragFor={(placeId) => drag.handle({ kind: "place", id: placeId })} full={full} />
          </Panel>
        </aside>

        <section className="min-w-0 space-y-3" aria-labelledby="builder-timeline-title">
          <div className="flex flex-wrap items-center justify-between gap-2 px-1">
            <h2 id="builder-timeline-title" className="font-display text-2xl">Percorso</h2>
            <Button size="sm" variant="ghost" disabled={v.days >= 14} onClick={() => {
              patch({ days: v.days + 1 });
              setSelectedDay(v.days);
            }}>+ Aggiungi giorno</Button>
          </div>
          {error("days") && <p className="text-sm text-red-700">{error("days")}</p>}
          {error("day_titles") && <p className="text-sm text-red-700">{error("day_titles")}</p>}
          {days.map((title, day) => {
            const stops = entries.flatMap((entry, index) => entry.stop.day_index === day ? [{ entry, index }] : []);
            const appendTarget = drag.target?.day === day && !drag.target.key;
            return (
              <section key={day} data-drop-day={day} aria-label={`Giorno ${day + 1}`}
                className={`space-y-3 rounded-2xl border bg-white p-3.5 transition ${appendTarget ? "border-terracotta-600 bg-sand-50" : "border-sand-200"}`}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-display text-xl">Giorno {day + 1}</h3>
                  <div className="flex flex-wrap items-center gap-2">
                    <Button size="sm" variant="ghost" aria-pressed={selectedDay === day} className="aria-pressed:bg-lagoon-900/8"
                      onClick={() => setSelectedDay(day)}>{selectedDay === day ? "Selezionato" : "Seleziona"}</Button>
                    {v.days > 1 && <Button size="sm" variant="danger" onClick={() => removeDay(day)}>Rimuovi giorno</Button>}
                  </div>
                </div>
                <label className="block">
                  <span className="sr-only">Titolo del giorno {day + 1}</span>
                  <input value={title ?? ""} maxLength={120} placeholder="Titolo del giorno (facoltativo)" className={inputClass}
                    onChange={(event) => patch({ day_titles: days.map((name, index) => index === day ? event.target.value : name) })} />
                </label>
                {error(`day_titles.${day}`) && <p className="text-xs text-red-700">{error(`day_titles.${day}`)}</p>}
                {stops.length > 0 && <ol className="ml-2 space-y-2 border-l border-terracotta-200">
                  {stops.map(({ entry, index }, dayIndex) => {
                    const { key, stop } = entry;
                    const place = placeById.get(stop.activity_id ?? 0);
                    const visitor = stats.visitorStops[index];
                    const stopIndex = state.stopKeys?.indexOf(key) ?? -1;
                    const prefix = `stops.${stopIndex}.`;
                    const invalid = Object.keys(state.fieldErrors ?? {}).some((field) => field.startsWith(prefix));
                    const activeDrop = drag.target?.key === key;
                    return (
                      <li key={key} id={`draft-${key}`} data-drop-stop={key} className="relative pl-4">
                        <span aria-hidden className="absolute -left-2.5 top-4.5 grid size-5 place-items-center rounded-full bg-lagoon-900 text-[10px] font-bold text-white">{index + 1}</span>
                        <div data-drag-card className={`rounded-xl bg-sand-50 ring-1 ${invalid ? "ring-red-300" : "ring-sand-200"}`}>
                          <StopEditor stop={stop} visitor={visitor} number={index + 1} place={place} expanded={expanded === key || invalid}
                            onToggle={() => setExpanded(expanded === key ? undefined : key)}
                            error={(field) => error(prefix + field)} update={(values) => updateStop(key, values)}
                            drag={drag.handle({ kind: "stop", key })} days={days}
                            placeIndex={dayIndex} dayCount={stops.length} hasNext={dayIndex < stops.length - 1} full={full}
                            onSwap={() => { setSwapKey(key); setLibraryOpen(true); scrollTo(libraryRef); }}
                            onUnlink={() => {
                              const coords = stopCoordinates(stop, place);
                              updateStop(key, {
                                title: stop.title || visitor.title, activity_id: null, activity_link_manual: true, address: visitor.address ?? null,
                                latitude: coords?.lat ?? null, longitude: coords?.lng ?? null, image_url: visitor.image ?? null,
                                opening_hours: visitor.openingHours ?? null,
                              });
                            }}
                            onDuplicate={() => addStop(stop, { day, key, after: true })}
                            onRemove={() => removeStop(entry, stops[dayIndex + 1]?.entry.key)}
                            onMove={(direction) => {
                              const target = stops[dayIndex + direction];
                              if (target) moveStop(key, { day, key: target.entry.key, after: direction === 1 });
                            }}
                            onDay={(destination) => moveStop(key, { day: destination })} />
                        </div>
                        {activeDrop && <span aria-hidden className={`pointer-events-none absolute inset-x-4 h-0.5 rounded bg-terracotta-600 ${drag.target?.after ? "-bottom-1" : "-top-1"}`} />}
                      </li>
                    );
                  })}
                </ol>}
                <button type="button" disabled={full} onClick={() => addStop(blankStop, { day }, true)}
                  className={`w-full rounded-xl border border-dashed px-3 py-2 text-sm font-medium text-lagoon-700 hover:bg-lagoon-900/5 disabled:opacity-50 ${appendTarget ? "border-terracotta-600" : "border-lagoon-900/20"}`}>
                  {stops.length ? "+ Tappa libera" : "Trascina un’attività qui o aggiungi una tappa"}
                </button>
              </section>
            );
          })}
          {full && <p className="text-sm text-lagoon-700">Hai raggiunto il limite di 100 tappe.</p>}
        </section>

        <aside id="itinerary-preview" ref={previewRef} className={`${previewOpen ? "" : "hidden"} min-w-0 space-y-3 scroll-m-4 xl:block`}>
          <h2 className="px-1 font-display text-xl">Anteprima visitatore</h2>
          <ItineraryCard itinerary={preview} lang="it" onOpenPlace={(placeId) => window.open(`/admin/activities/${placeId}`, "_blank", "noopener,noreferrer")}
            onOpenMap={() => scrollTo(mapRef)} />
          <section ref={mapRef} aria-labelledby="preview-map-title" className="space-y-2 scroll-m-4">
            <h3 id="preview-map-title" className="px-1 text-sm font-semibold">Mappa delle tappe</h3>
            <BuilderMap stops={preview.stops} />
          </section>
        </aside>
      </div>

      <p id="builder-drag-help" className="sr-only">
        Premi Invio per iniziare. Usa su e giù per cambiare posizione e sinistra o destra per cambiare giorno. Premi Invio per confermare o Esc per annullare.
      </p>
      <p className="sr-only" role="status">{drag.announcement || notice}</p>
      <div className="sticky bottom-2 z-10 flex flex-wrap items-end justify-end gap-2 sm:bottom-4">
        {removed && <div className="mr-auto flex flex-wrap items-center gap-2 rounded-xl bg-lagoon-900 px-3 py-2 text-sm text-white shadow-lg" role="status">
          <span>Tappa rimossa.</span>
          <button type="button" disabled={full} className="min-h-8 font-semibold text-sand-100 underline disabled:opacity-50" onClick={undoRemoval}>Annulla</button>
          <button type="button" aria-label="Chiudi avviso" className="grid size-8 place-items-center" onClick={() => setRemoved(undefined)}>×</button>
        </div>}
        <div className="flex items-center gap-3 rounded-2xl bg-white/95 p-2 shadow-lg ring-1 ring-lagoon-900/10 backdrop-blur">
          {dirty && <span className="pl-1 text-xs text-amber-900">Modifiche da salvare</span>}
          <SubmitButton variant="accent">{initial ? "Salva itinerario" : "Crea itinerario"}</SubmitButton>
        </div>
      </div>
    </form>
  );
}
