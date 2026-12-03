"use client";

import { useState } from "react";
import { Badge, Button, Field, inputClass } from "@/features/admin/ui";
import { groups, groupStyle, normalizeMap, placeGroup, type Group } from "@/features/map/categories";
import { imageUrl } from "@/lib/image-url";
import { safeHttpUrl } from "@/lib/itinerary";
import type { ItineraryPlace } from "@/lib/itinerary-input";
import { DragHandle, type DragHandleProps } from "./BuilderDrag";

const presets = ["Passeggiata", "Pranzo libero", "Pausa caffè", "Spostamento", "Tramonto"];

function GroupIcon({ group }: { group: Group }) {
  return <svg viewBox="0 0 24 24" className="size-4 shrink-0 fill-none stroke-current stroke-[1.7]" aria-hidden><path d={groupStyle(group).icon} /></svg>;
}

export function BuilderThumbnail({ image, group = "other" }: { image?: string | null; group?: Group }) {
  const url = safeHttpUrl(image);
  const style = groupStyle(group);
  return (
    <span aria-hidden className="relative grid size-11 shrink-0 place-items-center overflow-hidden rounded-xl"
      style={{ color: style.color, backgroundColor: style.tint }}>
      <GroupIcon group={group} />
      {url &&
        // eslint-disable-next-line @next/next/no-img-element
        <img src={imageUrl(url, { w: 108, h: 108 })} alt="" loading="lazy"
          className="absolute inset-0 size-full object-cover" onError={(event) => { event.currentTarget.hidden = true; }} />}
    </span>
  );
}

export function BuilderLibrary({ places, days, day, onDay, onAdd, onFree, swap, onCancelSwap, dragFor, full }: {
  places: ItineraryPlace[]; days: (string | null)[]; day: number;
  onDay: (day: number) => void; onAdd: (place: ItineraryPlace) => void; onFree: (title: string) => void;
  swap?: string; onCancelSwap: () => void; dragFor: (id: number) => DragHandleProps; full: boolean;
}) {
  const [search, setSearch] = useState("");
  const [group, setGroup] = useState<Group | "">("");
  const query = normalizeMap(search).split(" ").filter(Boolean);
  const visible = places.filter((place) => (!group || placeGroup(place) === group)
    && query.every((word) => normalizeMap([place.name, place.address, place.category].join(" ")).includes(word)));
  const chip = "inline-flex min-h-8 items-center gap-1 rounded-full border border-lagoon-900/10 px-2.5 text-xs font-medium aria-pressed:border-current aria-pressed:font-bold";

  return (
    <div className="space-y-4">
      {swap ? <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-sand-100 p-3 text-sm">
        <span className="wrap-anywhere">Sostituisci <strong>{swap}</strong></span>
        <Button size="sm" variant="ghost" onClick={onCancelSwap}>Annulla</Button>
      </div> : <div className="space-y-2 border-b border-sand-200 pb-4">
        <Button variant="accent" className="w-full" disabled={full} onClick={() => onFree("")}>+ Tappa libera</Button>
        <div className="flex flex-wrap gap-1.5" aria-label="Tappe rapide" role="group">
          {presets.map((title) => <Button key={title} size="sm" variant="ghost" disabled={full} onClick={() => onFree(title)}>{title}</Button>)}
        </div>
        {days.length > 1 && <Field label="Aggiungi al giorno">
          <select className={inputClass} value={day} onChange={(event) => onDay(Number(event.target.value))}>
            {days.map((title, index) => <option key={index} value={index}>Giorno {index + 1}{title && ` · ${title}`}</option>)}
          </select>
        </Field>}
      </div>}
      <label className="block">
        <span className="sr-only">Cerca attività</span>
        <input type="search" className={inputClass} placeholder="Cerca attività o indirizzo" value={search} onChange={(event) => setSearch(event.target.value)} />
      </label>
      <div className="flex flex-wrap gap-1" role="group" aria-label="Categorie attività">
        <button type="button" className={`${chip} bg-sand-100`} aria-pressed={!group} onClick={() => setGroup("")}>Tutte</button>
        {groups.map((item) => <button key={item.id} type="button" className={chip} aria-pressed={group === item.id}
          style={{ backgroundColor: item.tint, color: item.color }} onClick={() => setGroup(item.id)}>
          <GroupIcon group={item.id} />{item.labels[0]}
        </button>)}
      </div>
      {visible.length ? <ul className="max-h-80 space-y-1.5 overflow-y-auto pr-1 xl:max-h-[min(55dvh,38rem)]">
        {visible.map((place) => {
          const group = placeGroup(place);
          const label = swap ? `Sostituisci con ${place.name}` : `Aggiungi ${place.name} al giorno ${day + 1}`;
          return (
            <li key={place.id} data-drag-card className="flex min-w-0 items-center gap-2 rounded-xl bg-sand-50 p-1.5 ring-1 ring-inset ring-sand-200/80">
              {!(swap || full) && <DragHandle label={`Trascina ${place.name}`} drag={dragFor(place.id)} />}
              <BuilderThumbnail image={place.image} group={group} />
              <div className="min-w-0 flex-1">
                <p className="wrap-anywhere text-sm font-semibold leading-tight">{place.name}</p>
                <p className="mt-1 text-[11px] leading-tight text-lagoon-700">{groupStyle(group).labels[0]}</p>
                {place.address && <p className="truncate text-[11px] text-lagoon-700" title={place.address}>{place.address}</p>}
                {!place.published && <Badge tone="warn">Nascosta</Badge>}
              </div>
              <Button size="sm" variant="ghost" className="min-h-10 min-w-9 shrink-0 px-1 text-lg" aria-label={label} title={label}
                disabled={full && !swap} onClick={() => onAdd(place)}>{swap ? "↻" : "+"}</Button>
            </li>
          );
        })}
      </ul> : <p className="py-2 text-sm text-lagoon-700" role="status">Nessuna attività trovata.</p>}
    </div>
  );
}
