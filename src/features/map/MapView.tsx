"use client";

import "leaflet/dist/leaflet.css";
import "./map.css";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { AttributionControl, MapContainer, TileLayer } from "react-leaflet";
import { STRINGS, type Lang } from "@/lib/i18n";
import type { MapData } from "@/lib/types";
import { groups, groupStyle, mapPlaceCategory, normalizeMap, placeGroup, translatedLabel, type Group } from "./categories";
import { mapCopy } from "./copy";
import { distanceInKm, splitMapPlaces, TAORMINA, type Coordinates } from "./geo";
import { MapMarkers } from "./Markers";
import { MapPlaceList, MapPreview } from "./MapResults";
import { PlaceSheet } from "./PlaceSheet";
import { useMapSheet } from "./useMapSheet";

const EMPTY: MapData = { points: [], routes: [] };
const tileUrl = process.env.NEXT_PUBLIC_MAP_TILES_URL || "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
const attribution = process.env.NEXT_PUBLIC_MAP_ATTRIBUTION ||
  '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';

export default function MapView({ lang, onAsk, initialRouteId }: { lang: Lang; onAsk: (name: string) => void; initialRouteId?: number }) {
  const [response, setResponse] = useState<{ lang: Lang; data?: MapData } | null>(null);
  const [reload, setReload] = useState(0);
  const [query, setQuery] = useState("");
  const [group, setGroup] = useState<Group | "">("");
  const [subcategory, setSubcategory] = useState("");
  const [selection, setSelection] = useState<{ id: number; keyboard: boolean }>();
  const [showDetail, setShowDetail] = useState(false);
  const [routeId, setRouteId] = useState(initialRouteId);
  const [nearby, setNearby] = useState<Coordinates | null>(null);
  const [radius, setRadius] = useState(0);
  const [locating, setLocating] = useState(false);
  const [locationError, setLocationError] = useState<"denied" | "locationFailed">();
  const scene = useRef<HTMLDivElement>(null);
  const sheetPanel = useRef<HTMLElement>(null);
  const sheet = useMapSheet(scene, sheetPanel);
  const scroll = useRef<HTMLDivElement>(null);
  const grip = useRef<HTMLButtonElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const preview = useRef<HTMLElement>(null);
  const previewHeading = useRef<HTMLHeadingElement>(null);
  const mounted = useRef(true);
  const t = STRINGS[lang];
  const copy = mapCopy[lang];

  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);
  useEffect(() => {
    const controller = new AbortController();
    fetch(`/api/activities/map?lang=${lang}`, { signal: controller.signal })
      .then(async (result) => {
        if (!result.ok) throw new Error("map");
        const data = await result.json() as MapData;
        if (!Array.isArray(data?.points) || !Array.isArray(data?.routes)) throw new Error("map");
        if (!controller.signal.aborted) setResponse({ lang, data });
      })
      .catch(() => { if (!controller.signal.aborted) setResponse({ lang }); });
    return () => controller.abort();
  }, [lang, reload]);

  const current = response?.lang === lang ? response : null;
  const { points, routes } = current?.data ?? EMPTY;
  const index = useMemo(() => new Map(points.map((point) => [point.id, point])), [points]);
  const route = routes.find(({ id }) => routeId === id);
  const stops = useMemo(() => route?.stops.map((stop) => ({
    ...index.get(stop.activityId ?? 0), ...stop, id: -stop.id, category: index.get(stop.activityId ?? 0)?.category ?? null,
    routeStop: stop,
  })) ?? [], [route, index]);

  const distances = useMemo(() => new Map(
    nearby ? points.map((point) => [point.id, distanceInKm(nearby, point)]) : [],
  ), [nearby, points]);

  const availableCategories = useMemo(() => Array.from(new Map(points.flatMap((point) => {
    const category = mapPlaceCategory(point);
    return category?.group === group && !category.id.startsWith("group-") ? [[category.id, category] as const] : [];
  })).values()), [group, points]);

  const filtered = useMemo(() => {
    const words = normalizeMap(query).split(" ").filter(Boolean);
    const matches = points.filter((point) => {
      const match = mapPlaceCategory(point);
      const pointGroup = groupStyle(match?.group ?? "other");
      const searchable = normalizeMap([point.name, point.category, ...(match?.labels ?? []), ...pointGroup.labels].join(" "));
      return (!group || pointGroup.id === group) && (!subcategory || match?.id === subcategory) &&
        (!nearby || !radius || distances.get(point.id)! <= radius) && words.every((word) => searchable.includes(word));
    });
    if (nearby) matches.sort((a, b) => distances.get(a.id)! - distances.get(b.id)!);
    return matches;
  }, [distances, group, nearby, points, query, radius, subcategory]);

  const rows = route ? stops : filtered;
  const markers = useMemo(() => [...new Map(rows.map((point) => [point.id, point])).values()], [rows]);
  const { local, trips } = useMemo(() => splitMapPlaces(filtered), [filtered]);
  const selected = rows.find((point) => point.id === selection?.id);
  const tripKm = trips.find(({ point }) => point.id === selected?.id)?.km;
  const selectedKm = selected ? distances.get(selected.id) : undefined;
  const detail = showDetail && selected;
  const previewVisible = selected && !detail;

  useEffect(() => {
    if (selected && !detail && selection?.keyboard) previewHeading.current?.focus({ preventScroll: true });
  }, [detail, selected, selection]);

  function clearSelection(restoreFocus = false) {
    setSelection(undefined);
    setShowDetail(false);
    if (restoreFocus) {
      const fallback = grip.current?.offsetWidth ? grip.current : search.current;
      fallback?.focus({ preventScroll: true });
    }
  }

  function select(id: number, keyboard: boolean) {
    setSelection({ id, keyboard });
    setShowDetail(false);
    sheet.setSnap("peek");
  }

  function chooseGroup(next: Group | "") {
    clearSelection();
    setGroup(next);
    setSubcategory("");
    setRouteId(undefined);
    scroll.current?.scrollTo(0, 0);
  }

  function locate() {
    setLocationError(undefined);
    if (nearby) {
      clearSelection();
      setNearby(null);
      setRadius(0);
      return;
    }
    if (!navigator.geolocation) { setLocationError("locationFailed"); return; }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(({ coords }) => {
      if (!mounted.current) return;
      setLocating(false);
      setRouteId(undefined);
      clearSelection();
      setNearby([coords.latitude, coords.longitude]);
      sheet.setSnap("half");
      scroll.current?.scrollTo(0, 0);
    }, (error) => {
      if (!mounted.current) return;
      setLocating(false);
      setLocationError(error.code === 1 ? "denied" : "locationFailed");
    }, { timeout: 8000, maximumAge: 120_000 });
  }

  return (
    <div ref={scene} className="taoleia-map" data-snap={sheet.snap} data-dragging={sheet.dragging}
      style={{ "--sheet-height": `${sheet.height}px` } as CSSProperties}>
      <section className="map-viewport" aria-label={t.map}>
        <MapContainer center={TAORMINA} zoom={14} maxZoom={19} className="size-full" zoomControl={false} attributionControl={false}
          trackResize={false} zoomAnimation={!window.matchMedia("(prefers-reduced-motion: reduce)").matches}
          fadeAnimation={!window.matchMedia("(prefers-reduced-motion: reduce)").matches}>
          <AttributionControl position="bottomleft" prefix={false} />
          <TileLayer attribution={attribution} url={tileUrl} updateWhenZooming={false} />
          <MapMarkers points={markers} stops={stops} selected={selected ? selection : undefined} nearby={nearby}
            preview={preview} copy={copy} onSelect={select} onMapClick={() => clearSelection()}
            onReset={() => { clearSelection(); setRouteId(undefined); sheet.setSnap("peek"); }} />
        </MapContainer>

        {(!current || !current.data || locationError) && (
          <div className="map-notice" role="status">
            {!current ? t.mapLoading : !current.data ? copy.dataUnavailable : locationError && copy[locationError]}
            {current && !current.data && <button type="button" onClick={() => {
              setResponse(null);
              setReload((value) => value + 1);
            }}>{copy.retry}</button>}
          </div>
        )}

        {previewVisible && <MapPreview key={selected.id} point={selected} lang={lang}
          km={selectedKm ?? tripKm} fromTown={selectedKm === undefined && tripKm !== undefined}
          panel={preview} heading={previewHeading} onClose={() => clearSelection(true)} onAsk={onAsk}
          onOpen={() => { scroll.current?.scrollTo(0, 0); setShowDetail(true); sheet.setSnap("full"); }} />}
      </section>

      <aside ref={sheetPanel} className="taoleia-map-sheet" data-detail={!!detail} aria-labelledby="map-sheet-title">
        <button type="button" ref={grip} {...sheet.handle} className="map-sheet-grip" aria-controls="map-places"
          aria-expanded={sheet.snap !== "peek"} aria-label={sheet.snap === "full" ? copy.shrink : copy.expand}>
          <span aria-hidden />
        </button>
        <div className="map-sheet-header">
          <h1 id="map-sheet-title" className={detail ? "sr-only" : undefined}>{detail ? detail.name : copy.explore}</h1>
          {!detail && current?.data && <span>{rows.length} {copy.places.toLocaleLowerCase(lang)}</span>}
        </div>

        {!detail && <>
          <div className="map-search-row">
            <label className="map-search">
              <svg viewBox="0 0 24 24" className="map-icon" aria-hidden><path d="M21 21l-5-5m2-5a7 7 0 1 1-14 0 7 7 0 0 1 14 0Z" /></svg>
              <span className="sr-only">{copy.search}</span>
              <input ref={search} type="search" value={query} placeholder={copy.search} onChange={(event) => {
                clearSelection();
                setQuery(event.target.value);
                setRouteId(undefined);
                if (sheet.snap === "peek") sheet.setSnap("half");
                scroll.current?.scrollTo(0, 0);
              }} />
            </label>
            <button type="button" className="map-nearby" aria-pressed={!!nearby} disabled={locating} onClick={locate}>
              <svg viewBox="0 0 24 24" className="map-icon" aria-hidden><path d="m3 11 18-8-8 18-2-8-8-2Z" /></svg>
              {locating ? copy.locating : copy.nearby}
            </button>
          </div>

          <div className="map-chips" role="group" aria-label={copy.filters}>
            <button type="button" className="map-chip" aria-pressed={!group && !route} onClick={() => chooseGroup("")}>{copy.all}</button>
            {groups.map((item) => (
              <button key={item.id} type="button" className="map-chip" aria-pressed={group === item.id && !route}
                style={{ "--chip-color": item.color, "--chip-tint": item.tint } as CSSProperties}
                onClick={() => chooseGroup(item.id)}>
                <svg viewBox="0 0 24 24" className="map-icon" aria-hidden><path d={item.icon} /></svg>
                {translatedLabel(item.labels, lang)}
              </button>
            ))}
          </div>
        </>}

        <div id="map-places" ref={scroll} className="map-sheet-body">
          {detail ? (
            <PlaceSheet key={`${lang}/${detail.id}`} point={detail.routeStop?.activityId ? { ...detail, id: detail.routeStop.activityId } : detail} lang={lang} km={selectedKm} onAsk={onAsk} onBack={() => {
              setShowDetail(false);
              setSelection({ id: detail.id, keyboard: true });
              sheet.setSnap("peek");
            }} />
          ) : <>
            {(availableCategories.length > 1 || nearby || routes.length > 0) && (
              <div className="map-more-filters">
                {availableCategories.length > 1 && !route && <div className="map-subcategories" role="group"
                  aria-label={translatedLabel(groupStyle(group || "other").labels, lang)}>
                  <button type="button" className="map-chip" aria-pressed={!subcategory}
                    onClick={() => { clearSelection(); setSubcategory(""); }}>{copy.all}</button>
                  {availableCategories.map((category) => <button key={category.id} type="button" className="map-chip"
                    aria-pressed={subcategory === category.id}
                    onClick={() => { clearSelection(); setSubcategory(category.id); }}>{translatedLabel(category.labels, lang)}</button>)}
                </div>}
                {nearby && <label>
                  {copy.radius}
                  <select value={radius} onChange={(event) => { clearSelection(); setRadius(Number(event.target.value)); }}>
                    <option value={0}>{copy.anyDistance}</option>
                    {[0.25, 0.5, 1, 2, 5].map((km) => <option value={km} key={km}>{km < 1 ? `${km * 1000} m` : `${km} km`}</option>)}
                  </select>
                </label>}
                {routes.length > 0 && <label>
                  {copy.routes}
                  <select value={route?.id ?? ""} onChange={(event) => {
                    clearSelection();
                    setRouteId(Number(event.target.value) || undefined);
                    setNearby(null);
                    setRadius(0);
                    sheet.setSnap("half");
                  }}>
                    <option value="">{copy.noRoute}</option>
                    {routes.map(({ id, title }) => <option key={id} value={id}>{title}</option>)}
                  </select>
                </label>}
              </div>
            )}

            {current?.data && !rows.length && <p className="map-empty" role="status">{copy.noPlaces}</p>}
            {route ? <>
              <p className="map-route-hint">{copy.routeHint}</p>
              <MapPlaceList route places={stops.map((point) => ({ point }))} lang={lang} onSelect={select} />
            </> : nearby ? (
              <MapPlaceList places={filtered.map((point) => ({ point }))} lang={lang} distances={distances} onSelect={select} />
            ) : <>
              {local.length > 0 && <section className="map-list-section" aria-labelledby="map-list-local">
                <h2 id="map-list-local">{copy.aroundTown}</h2>
                <MapPlaceList places={local.map((point) => ({ point }))} lang={lang} onSelect={select} />
              </section>}
              {trips.length > 0 && <section className="map-list-section" aria-labelledby="map-list-trips">
                <h2 id="map-list-trips">{copy.dayTrips}</h2>
                <MapPlaceList places={trips} lang={lang} onSelect={select} />
              </section>}
            </>}
            <Link href={`/come-funziona?lang=${lang}`} className="map-about">{copy.about}</Link>
          </>}
        </div>
      </aside>
    </div>
  );
}
