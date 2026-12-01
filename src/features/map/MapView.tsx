"use client";

import { imageUrl } from "@/lib/image-url";
import "leaflet/dist/leaflet.css";
import "./map.css";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent } from "react";
import { MapContainer, TileLayer } from "react-leaflet";
import { STRINGS, type Lang } from "@/lib/i18n";
import type { MapData } from "@/lib/types";
import { groups, groupStyle, mapPlaceCategory, normalizeMap, translatedLabel, type Group } from "./categories";
import { mapCopy } from "./copy";
import { distanceInKm, type Coordinates } from "./geo";
import { MapMarkers } from "./Markers";
import { CategoryName, Distance, PartnerTag, PlaceSheet } from "./PlaceSheet";

const TAORMINA: Coordinates = [37.8516, 15.2853];
const EMPTY: MapData = { points: [], routes: [] };
const tileUrl = process.env.NEXT_PUBLIC_MAP_TILES_URL || "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
const attribution = process.env.NEXT_PUBLIC_MAP_ATTRIBUTION ||
  '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';

type Height = "collapsed" | "peek" | "expanded";
const heights: Record<Height, string> = { collapsed: "2.75rem", peek: "40%", expanded: "79%" };

export default function MapView({ lang, onAsk }: { lang: Lang; onAsk: (name: string) => void }) {
  const [response, setResponse] = useState<{ lang: Lang; data?: MapData } | null>(null);
  const [reload, setReload] = useState(0);
  const [query, setQuery] = useState("");
  const [group, setGroup] = useState<Group | "">("");
  const [subcategory, setSubcategory] = useState("");
  const [selection, setSelection] = useState<number>();
  const [routeId, setRouteId] = useState<number>();
  const [nearby, setNearby] = useState<Coordinates | null>(null);
  const [radius, setRadius] = useState(1);
  const [locating, setLocating] = useState(false);
  const [locationError, setLocationError] = useState<"denied" | "locationFailed">();
  const [height, setHeight] = useState<Height>("peek");
  const [dragHeight, setDragHeight] = useState<number>();
  const scene = useRef<HTMLDivElement>(null);
  const sheet = useRef<HTMLElement>(null);
  const scroll = useRef<HTMLDivElement>(null);
  const drag = useRef<{ start: number; initial: number; moved: boolean } | null>(null);
  const mounted = useRef(true);
  const listFocus = useRef<number | undefined>(undefined);
  const t = STRINGS[lang];
  const copy = mapCopy[lang];

  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);
  useEffect(() => {
    const controller = new AbortController();
    fetch(`/api/activities/map?lang=${lang}`, { signal: controller.signal })
      .then((result) => {
        if (!result.ok) throw new Error("map");
        return result.json() as Promise<MapData>;
      })
      .then((data) => { if (!controller.signal.aborted) setResponse({ lang, data }); })
      .catch(() => { if (!controller.signal.aborted) setResponse({ lang }); });
    return () => controller.abort();
  }, [lang, reload]);

  const current = response?.lang === lang ? response : null;
  const { points, routes } = current?.data ?? EMPTY;
  const index = useMemo(() => new Map(points.map((point) => [point.id, point])), [points]);
  const route = routes.find(({ id }) => routeId === id);
  const stops = useMemo(() => route?.stops.flatMap((id) => index.get(id) ?? []) ?? [], [route, index]);
  const distances = useMemo(() => new Map(
    nearby ? points.map((point) => [point.id, distanceInKm(nearby, point)]) : [],
  ), [nearby, points]);
  const availableCategories = useMemo(() => Array.from(new Map(points.flatMap((point) => {
    const category = mapPlaceCategory(point);
    return category ? [[category.id, category] as const] : [];
  })).values()), [points]);
  const filtered = useMemo(() => {
    const words = normalizeMap(query).split(" ").filter(Boolean);
    const matches = points.filter((point) => {
      const match = mapPlaceCategory(point);
      const pointGroup = groupStyle(match?.group ?? "other");
      const searchable = normalizeMap([point.name, point.category, ...(match?.labels ?? []), ...pointGroup.labels].join(" "));
      return (!group || pointGroup.id === group) && (!subcategory || match?.id === subcategory) &&
        (!nearby || (distances.get(point.id) ?? Infinity) <= radius) &&
        words.every((word) => searchable.includes(word));
    });
    if (nearby) matches.sort((a, b) => distances.get(a.id)! - distances.get(b.id)!);
    return matches;
  }, [distances, group, nearby, points, query, radius, subcategory]);
  const rows = route ? stops : filtered;
  const markers = useMemo(() => [...new Map(rows.map((point) => [point.id, point])).values()], [rows]);
  const selected = rows.find((point) => point.id === selection);

  useEffect(() => {
    if (selected) scroll.current?.scrollTo(0, 0);
  }, [selected]);

  function select(id: number) {
    listFocus.current = id;
    setSelection(id);
    setHeight("peek");
  }

  function locate() {
    setLocationError(undefined);
    if (nearby) { setNearby(null); return; }
    if (!navigator.geolocation) { setLocationError("locationFailed"); return; }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(({ coords }) => {
      if (!mounted.current) return;
      setLocating(false);
      setRouteId(undefined);
      setSelection(undefined);
      setNearby([coords.latitude, coords.longitude]);
    }, (error) => {
      if (!mounted.current) return;
      setLocating(false);
      setLocationError(error.code === 1 ? "denied" : "locationFailed");
    }, { timeout: 8000, maximumAge: 120_000 });
  }

  function beginDrag(event: PointerEvent<HTMLButtonElement>) {
    if (event.button !== 0 || !sheet.current) return;
    drag.current = { start: event.clientY, initial: sheet.current.offsetHeight, moved: false };
    event.currentTarget.setPointerCapture(event.pointerId);
  }
  function moveDrag(event: PointerEvent<HTMLButtonElement>) {
    if (!drag.current || !scene.current) return;
    const distance = drag.current.start - event.clientY;
    if (Math.abs(distance) < 6 && !drag.current.moved) return;
    drag.current.moved = true;
    setDragHeight(Math.max(44, Math.min(scene.current.offsetHeight * 0.79, drag.current.initial + distance)));
  }
  function finishDrag(event: PointerEvent<HTMLButtonElement>) {
    if (!drag.current) return;
    const movement = drag.current.start - event.clientY;
    if (drag.current.moved && event.type !== "pointercancel") {
      const ratio = (drag.current.initial + movement) / (scene.current?.offsetHeight || 1);
      setHeight(ratio < 0.21 ? "collapsed" : ratio < 0.6 ? "peek" : "expanded");
    }
    setDragHeight(undefined);
    if (event.type === "pointercancel") drag.current = null;
  }

  const chip = (active: boolean) => `shrink-0 rounded-full border px-2.5 py-1 text-xs font-medium ${
    active ? "border-lagoon-900 bg-lagoon-900 text-white" : "border-lagoon-900/15 bg-white hover:bg-sand-100"}`;

  return (
    <div ref={scene} className="taoleia-map relative isolate grid size-full overflow-hidden rounded-3xl bg-sand-100 text-lagoon-900 md:grid-cols-[minmax(0,1fr)_clamp(12rem,40%,18rem)]">
      <div className="isolate h-full min-h-0 min-w-0 pb-9 md:pb-0">
        <MapContainer center={TAORMINA} zoom={15} className="size-full" scrollWheelZoom
          zoomAnimation={typeof window !== "undefined" && !window.matchMedia("(prefers-reduced-motion: reduce)").matches}>
          <TileLayer attribution={attribution} url={tileUrl} />
          <MapMarkers points={markers} stops={stops} selected={selected?.id} nearby={nearby} radius={radius} hereLabel={copy.here} onSelect={select} />
        </MapContainer>
      </div>
      <aside ref={sheet} data-dragging={dragHeight !== undefined} style={{
        "--sheet-height": dragHeight === undefined ? heights[height] : `${dragHeight}px`,
      } as CSSProperties} className="taoleia-map-sheet absolute inset-x-0 bottom-0 z-[500] flex min-h-0 flex-col overflow-hidden rounded-t-2xl bg-sand-50 shadow-[0_-4px_18px_#082c3320] md:relative md:rounded-none md:border-l md:border-lagoon-900/10 md:shadow-none">
        <button type="button" aria-expanded={height !== "collapsed"} aria-controls="map-places"
          aria-label={height === "expanded" ? copy.shrink : copy.expand}
          onPointerDown={beginDrag} onPointerMove={moveDrag} onPointerUp={finishDrag} onPointerCancel={finishDrag}
          onClick={(event) => {
            if (!drag.current?.moved || event.detail === 0) setHeight(height === "expanded" ? "collapsed" : "expanded");
            drag.current = null;
          }}
          className="grid h-11 shrink-0 touch-none place-content-center gap-1 text-xs font-semibold md:hidden">
          <span aria-hidden className="mx-auto block h-1 w-10 rounded-full bg-lagoon-900/30" />
          <span>{selected?.name ?? `${copy.places}${current?.data ? ` · ${rows.length}` : ""}`}</span>
        </button>
        <div id="map-places" ref={scroll} className={`${height === "collapsed" ? "hidden md:block" : ""} min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-4 md:pt-4`}>
          {selected ? <PlaceSheet key={`${lang}/${selected.id}`} point={selected} lang={lang} km={distances.get(selected.id)}
            onAsk={onAsk} onBack={() => {
              setSelection(undefined);
              requestAnimationFrame(() => { scroll.current?.querySelector<HTMLButtonElement>(`[data-place-id="${listFocus.current}"]`)?.focus(); });
            }} /> : (
            <>
              <div className="space-y-3 border-b border-lagoon-900/10 pb-3">
                <label className="block">
                  <span className="sr-only">{copy.search}</span>
                  <input type="search" value={query} onChange={(event) => { setQuery(event.target.value); setRouteId(undefined); }}
                    className="w-full rounded-xl border border-lagoon-900/15 bg-white px-3 py-2 text-sm focus:border-lagoon-700" placeholder={copy.search} />
                </label>
                <div className="flex gap-1.5 overflow-x-auto py-1 md:flex-wrap md:overflow-visible" role="group" aria-label={copy.filters}>
                  <button type="button" className={chip(!group && !route)} aria-pressed={!group && !route}
                    onClick={() => { setGroup(""); setSubcategory(""); setRouteId(undefined); }}>{copy.all}</button>
                  {groups.map((item) => (
                    <button key={item.id} type="button" className={chip(group === item.id && !route)} aria-pressed={group === item.id && !route}
                      onClick={() => { setGroup(item.id); setSubcategory(""); setRouteId(undefined); }}>
                      <span className="mr-1 inline-block size-2 rounded-full" style={{ backgroundColor: item.color }} aria-hidden />
                      {translatedLabel(item.labels, lang)}
                    </button>
                  ))}
                </div>
                {group && group !== "other" && !route && (
                  <div className="flex flex-wrap gap-1.5" role="group" aria-label={translatedLabel(groupStyle(group).labels, lang)}>
                    <button type="button" className={chip(!subcategory)} aria-pressed={!subcategory} onClick={() => setSubcategory("")}>{copy.all}</button>
                    {availableCategories.filter((category) => category.group === group).map((category) => (
                      <button key={category.id} type="button" className={chip(subcategory === category.id)} aria-pressed={subcategory === category.id}
                        onClick={() => setSubcategory(category.id)}>{translatedLabel(category.labels, lang)}</button>
                    ))}
                  </div>
                )}
                <div className="flex flex-wrap items-center gap-2">
                  <button type="button" aria-pressed={!!nearby} disabled={locating} onClick={locate}
                    className={`${chip(!!nearby)} disabled:opacity-60`}>{locating ? copy.locating : copy.nearby}</button>
                  {nearby && !route && <label className="flex items-center gap-1 text-xs">
                    {copy.radius}
                    <select className="rounded-md border border-lagoon-900/20 bg-white px-1 py-1" value={radius}
                      onChange={(event) => setRadius(Number(event.target.value))}>
                      {[0.25, 0.5, 1, 2, 5].map((km) => <option value={km} key={km}>{km < 1 ? `${km * 1000} m` : `${km} km`}</option>)}
                    </select>
                  </label>}
                </div>
                {locationError && <p role="status" className="text-xs text-lagoon-700">{copy[locationError]}</p>}
                {routes.length > 0 && <label className="grid gap-1 text-xs font-semibold">
                  {copy.routes}
                  <select value={route?.id ?? ""} onChange={(event) => {
                    setRouteId(Number(event.target.value) || undefined);
                    setNearby(null);
                    setSelection(undefined);
                    setHeight("peek");
                  }} className="w-full rounded-lg border border-lagoon-900/15 bg-white p-2 text-sm font-normal">
                    <option value="">{copy.noRoute}</option>
                    {routes.map(({ id, title }) => <option key={id} value={id}>{title}</option>)}
                  </select>
                </label>}
              </div>

              {!current && <p className="py-4 text-sm" role="status">{t.mapLoading}</p>}
              {current && !current.data && <div className="my-3 flex items-center gap-2 text-sm" role="status">
                <p>{t.error}</p>
                <button type="button" className="underline" onClick={() => { setResponse(null); setReload(reload + 1); }}>{copy.retry}</button>
              </div>}
              {route && <p className="pt-3 text-xs text-lagoon-700">{copy.routeHint}</p>}
              {current?.data && rows.length === 0 && <p className="py-4 text-sm">{copy.noPlaces}</p>}
              <ul className="divide-y divide-lagoon-900/10">
                {rows.map((point, position) => {
                  const km = distances.get(point.id);
                  const style = groupStyle(mapPlaceCategory(point)?.group ?? "other");
                  return (
                    <li key={route ? `${point.id}/${position}` : point.id}>
                      <button type="button" data-place-id={point.id} onClick={() => select(point.id)}
                        className="flex w-full items-center gap-3 rounded-lg py-3 text-left hover:bg-sand-100">
                        {route ? <span className="grid size-9 shrink-0 place-items-center rounded-full text-sm font-semibold text-white" style={{ backgroundColor: style.color }}>{position + 1}</span> :
                          point.image ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img src={imageUrl(point.image, { w: 88, h: 88 })} alt="" className="size-11 shrink-0 rounded-lg object-cover" loading="lazy" />
                          ) : <span className="grid size-11 shrink-0 place-items-center rounded-lg text-white" style={{ backgroundColor: style.color }}>
                            <svg viewBox="0 0 24 24" className="size-5" aria-hidden fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><path d={style.icon} /></svg>
                          </span>}
                        <span className="min-w-0 flex-1">
                          <span className="block break-words text-sm font-semibold">{point.name}</span>
                          <span className="flex flex-wrap items-center gap-1.5 text-xs text-lagoon-700">
                            <CategoryName point={point} lang={lang} />
                            {km !== undefined && <Distance km={km} lang={lang} />}
                            {point.sponsored && <PartnerTag lang={lang} />}
                          </span>
                        </span>
                        <span aria-hidden className="text-lagoon-700">›</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </>
          )}
          <Link href={`/come-funziona?lang=${lang}`} className="mt-3 inline-block text-xs text-lagoon-700 underline underline-offset-2">{copy.about}</Link>
        </div>
      </aside>
    </div>
  );
}
