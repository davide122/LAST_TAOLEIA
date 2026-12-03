"use client";

import { useState, useTransition, type ChangeEvent } from "react";
import { Badge, Button, Field, inputClass } from "@/features/admin/ui";
import { ITINERARY } from "@/lib/i18n";
import { euro, travelModes } from "@/lib/itinerary";
import { stopCoordinates } from "@/lib/itinerary-visitor";
import { placeGroup } from "@/features/map/categories";
import type { ItineraryPlace, ItineraryStopInput } from "@/lib/itinerary-input";
import type { VisitorItineraryStop } from "@/lib/types";
import { resolveItineraryCoordinates } from "./actions";
import { DragHandle, type DragHandleProps } from "./BuilderDrag";
import { BuilderThumbnail } from "./BuilderLibrary";
import { parseCoordinates } from "./builder-model";

const copy = ITINERARY.it;
const asNumber = (event: ChangeEvent<HTMLInputElement>) => Number.isFinite(event.target.valueAsNumber) ? event.target.valueAsNumber : null;

function CoordinateField({ stop, update, error }: {
  stop: ItineraryStopInput; update: (patch: Partial<ItineraryStopInput>) => void; error?: string;
}) {
  const [input, setInput] = useState<string | null>(null);
  const [failure, setFailure] = useState("");
  const [pending, resolve] = useTransition();
  const current = stopCoordinates(stop);
  const text = input ?? (current ? `${current.lat}, ${current.lng}` : "");
  const invalid = !!input?.trim() && !parseCoordinates(input);
  const message = failure || (invalid ? "Usa latitudine, longitudine o risolvi il link di Google Maps." : error);

  function setPoint(point: { lat: number; lng: number } | null) {
    update({ latitude: point?.lat ?? null, longitude: point?.lng ?? null });
  }

  return (
    <div className="sm:col-span-2">
      <div className="flex items-start gap-2">
        <Field label="Coordinate o link Maps" error={message} className="min-w-0 flex-1">
          <input className={inputClass} value={text} placeholder="37.8516, 15.2853" aria-invalid={invalid || !!error}
            maxLength={2048} disabled={pending} onChange={(event) => {
              const value = event.target.value;
              setFailure("");
              setInput(value);
              setPoint(parseCoordinates(value));
            }} />
        </Field>
        {invalid && /^https:\/\//i.test(text.trim()) && <Button className="mt-6 shrink-0" variant="ghost" disabled={pending} onClick={() => {
          resolve(async () => {
            const result = await resolveItineraryCoordinates(text.trim());
            if (!result) {
              setFailure("Non sono riuscito a trovare le coordinate del link.");
              return;
            }
            setInput(null);
            setFailure("");
            setPoint({ lat: result[0], lng: result[1] });
          });
        }}>{pending ? "Ricerca…" : "Risolvi"}</Button>}
      </div>
    </div>
  );
}

export function StopEditor({
  stop, visitor, place, number, expanded, onToggle, update, error, drag, hasNext, days, placeIndex, dayCount,
  onSwap, onUnlink, onDuplicate, onRemove, onMove, onDay, full,
}: {
  stop: ItineraryStopInput; visitor: VisitorItineraryStop; place?: ItineraryPlace; number: number;
  expanded: boolean; onToggle: () => void; update: (patch: Partial<ItineraryStopInput>) => void;
  error: (field: keyof ItineraryStopInput) => string | undefined; drag: DragHandleProps; hasNext: boolean;
  days: (string | null)[]; placeIndex: number; dayCount: number; onSwap: () => void; onUnlink: () => void;
  onDuplicate: () => void; onRemove: () => void; onMove: (direction: -1 | 1) => void; onDay: (day: number) => void; full: boolean;
}) {
  const title = visitor.title || "Tappa senza titolo";
  const time = [stop.start_time, stop.end_time].filter(Boolean).join("–");
  const travel = visitor.travel;
  const customTravel = stop.travel_mode !== null || stop.travel_minutes !== null || !!stop.travel_to_next;
  const detailsId = `editor-tappa-${number}`;
  function setTravel(patch: Partial<ItineraryStopInput>) {
    update({ travel_mode: travel?.mode ?? null, travel_minutes: travel?.minutes ?? null,
      travel_to_next: travel?.text ?? null, ...patch });
  }

  return (
    <>
      <div className="flex min-w-0 items-center gap-1.5 px-2 py-2.5">
        <DragHandle label={`Trascina tappa ${number}, ${title}`} drag={drag} />
        <BuilderThumbnail image={visitor.image} group={place ? placeGroup(place) : "other"} />
        <button type="button" onClick={onToggle} aria-expanded={expanded} aria-controls={detailsId}
          className="flex min-h-11 min-w-0 flex-1 items-center justify-between gap-2 rounded-lg text-left">
          <span className="min-w-0">
            <span className="block wrap-anywhere font-semibold leading-tight">{title}</span>
            <span className="mt-1 flex flex-wrap items-center gap-1.5 text-xs tabular-nums text-lagoon-700">
              <span>{[time, stop.duration_minutes != null ? copy.minutes(stop.duration_minutes) : ""].filter(Boolean).join(" · ") || (place ? "Attività collegata" : "Tappa libera")}</span>
              {stop.price_eur !== null && <Badge tone="good">{stop.price_eur === 0 ? copy.free : euro(stop.price_eur, "it")}</Badge>}
              {stop.booking_required && <Badge tone="warn">Prenotazione</Badge>}
              {place && !place.published && <Badge tone="warn">Nascosta</Badge>}
            </span>
          </span>
          <span aria-hidden className="px-1 text-lagoon-700">{expanded ? "⌃" : "⌄"}</span>
        </button>
      </div>

      {expanded && <div id={detailsId} className="space-y-4 border-t border-sand-200 px-3 py-4">
        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" variant="ghost" onClick={onSwap}>{place ? "Sostituisci attività" : "Collega attività"}</Button>
          {place && <Button size="sm" variant="ghost" onClick={onUnlink}>Scollega attività</Button>}
          <span className="text-xs text-red-700">{error("activity_id")}</span>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          {!place && <>
            <Field label="Titolo tappa" error={error("title")} className="sm:col-span-2">
              <input className={inputClass} value={stop.title} maxLength={255} onChange={(event) => update({ title: event.target.value })} />
            </Field>
            <Field label="Indirizzo" error={error("address")} className="sm:col-span-2">
              <input className={inputClass} value={stop.address ?? ""} maxLength={500} onChange={(event) => update({ address: event.target.value })} />
            </Field>
            <CoordinateField stop={stop} update={update} error={error("latitude") ?? error("longitude")} />
            <Field label="Immagine (URL)" error={error("image_url")}>
              <input type="url" className={inputClass} value={stop.image_url ?? ""} maxLength={2048} onChange={(event) => update({ image_url: event.target.value })} />
            </Field>
            <Field label="Link (URL)" error={error("link_url")}>
              <input type="url" className={inputClass} value={stop.link_url ?? ""} maxLength={2048} onChange={(event) => update({ link_url: event.target.value })} />
            </Field>
          </>}
          <Field label="Inizio" error={error("start_time")}>
            <input type="time" className={inputClass} value={stop.start_time ?? ""} onChange={(event) => update({ start_time: event.target.value || null })} />
          </Field>
          <Field label="Fine" error={error("end_time")}>
            <input type="time" className={inputClass} value={stop.end_time ?? ""} onChange={(event) => update({ end_time: event.target.value || null })} />
          </Field>
          <Field label="Durata (minuti)" error={error("duration_minutes")}>
            <input type="number" min={0} step={1} className={inputClass} value={stop.duration_minutes ?? ""} onChange={(event) => update({ duration_minutes: asNumber(event) })} />
          </Field>
          <Field label="Prezzo a persona (€)" error={error("price_eur")}>
            <input type="number" min={0} max={999999.99} step=".01" className={inputClass} value={stop.price_eur ?? ""}
              onChange={(event) => update({ price_eur: asNumber(event) })} />
          </Field>
          <label className="flex min-h-8 items-center gap-2 text-sm">
            <input type="checkbox" checked={stop.price_eur === 0} onChange={(event) => update({ price_eur: event.target.checked ? 0 : null })} /> Gratuito
          </label>
          <label className="flex min-h-8 items-center gap-2 text-sm">
            <input type="checkbox" checked={stop.booking_required} onChange={(event) => update({ booking_required: event.target.checked })} /> Prenotazione obbligatoria
          </label>
          <Field label="Nota sul prezzo" error={error("price_note")} className="sm:col-span-2">
            <input className={inputClass} value={stop.price_note ?? ""} maxLength={500} onChange={(event) => update({ price_note: event.target.value })} />
          </Field>
          <Field label="Orari di apertura" error={error("opening_hours")} hint={place?.opening_hours ? `Dalla scheda: ${place.opening_hours}` : undefined} className="sm:col-span-2">
            <input className={inputClass} value={stop.opening_hours ?? ""} maxLength={1000} placeholder={place?.opening_hours ?? "09:00–18:00"}
              onChange={(event) => update({ opening_hours: event.target.value })} />
          </Field>
          <Field label="Descrizione per il visitatore" error={error("description")} className="sm:col-span-2">
            <textarea className={inputClass} rows={2} value={stop.description ?? ""} maxLength={5000} onChange={(event) => update({ description: event.target.value })} />
          </Field>
          <Field label="Il consiglio di Taoleia" error={error("tip")} className="sm:col-span-2">
            <textarea className={inputClass} rows={2} value={stop.tip ?? ""} maxLength={2000} onChange={(event) => update({ tip: event.target.value })} />
          </Field>
        </div>
        {(hasNext || customTravel) && (
          <fieldset className="grid gap-3 rounded-xl bg-sand-50 p-3 sm:grid-cols-2">
            <legend className="px-1 text-sm font-semibold">Verso la prossima tappa</legend>
            <Field label="Mezzo" error={error("travel_mode")}>
              <select className={inputClass} value={travel?.mode ?? ""} onChange={(event) => setTravel({ travel_mode: (event.target.value || null) as ItineraryStopInput["travel_mode"] })}>
                <option value="">Da indicare</option>
                {travelModes.map((mode) => <option key={mode} value={mode}>{copy.travel[mode][0]}</option>)}
              </select>
            </Field>
            <Field label="Minuti" error={error("travel_minutes")}>
              <input type="number" className={inputClass} min={0} step={1} value={travel?.minutes ?? ""} onChange={(event) => setTravel({ travel_minutes: asNumber(event) })} />
            </Field>
            <Field label="Note sullo spostamento" error={error("travel_to_next")} className="sm:col-span-2">
              <input className={inputClass} value={travel?.text ?? ""} maxLength={500} onChange={(event) => setTravel({ travel_to_next: event.target.value })} />
            </Field>
            {customTravel ? <Button size="sm" variant="ghost" className="w-fit sm:col-span-2"
              onClick={() => update({ travel_mode: null, travel_minutes: null, travel_to_next: null })}>Ripristina stima automatica</Button>
              : travel && <p className="text-xs text-lagoon-700 sm:col-span-2">Stima in linea d’aria. Adegua il tempo al percorso.</p>}
          </fieldset>
        )}
        <div className="flex flex-wrap gap-2 border-t border-sand-200 pt-3">
          <Button size="sm" variant="ghost" disabled={placeIndex === 0} onClick={() => onMove(-1)}>Sposta su</Button>
          <Button size="sm" variant="ghost" disabled={placeIndex === dayCount - 1} onClick={() => onMove(1)}>Sposta giù</Button>
          <Button size="sm" variant="ghost" disabled={full} onClick={onDuplicate}>Duplica</Button>
          <Button size="sm" variant="danger" onClick={onRemove}>Rimuovi</Button>
        </div>
        {days.length > 1 && <Field label="Sposta in un altro giorno">
          <select className={inputClass} value={stop.day_index} onChange={(event) => onDay(Number(event.target.value))}>
            {days.map((name, index) => <option key={index} value={index}>Giorno {index + 1}{name && ` · ${name}`}</option>)}
          </select>
        </Field>}
      </div>}
    </>
  );
}
