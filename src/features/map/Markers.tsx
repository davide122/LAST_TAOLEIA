"use client";

import L from "leaflet";
import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from "react";
import { Marker, Polyline, Tooltip, useMap, useMapEvents } from "react-leaflet";
import type { MapPoint } from "@/lib/types";
import { groups, groupStyle, placeGroup, type Group } from "./categories";
import type { MapCopy } from "./copy";
import { gridClusters, TAORMINA, type Coordinates } from "./geo";

const icons = new Map<string, L.DivIcon>();

function placeIcon(group: Group, selected: boolean, sponsored: boolean, number?: string) {
  const key = `${group}/${selected}/${sponsored}`;
  const cached = !number && icons.get(key);
  if (cached) return cached;
  const { color, icon } = groupStyle(group);
  const width = selected ? 46 : 36;
  const height = selected ? 53 : 42;
  const detail = number
    ? `<text x="18" y="23" fill="white" text-anchor="middle" font-family="sans-serif" font-size="14" font-weight="700">${number}</text>`
    : `<path d="${icon}" transform="translate(8 7) scale(.83)" fill="none" stroke="white" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>`;
  const marker = L.divIcon({
    className: `taoleia-map-marker${selected ? " is-selected" : ""}`,
    iconSize: [width, height], iconAnchor: [width / 2, height - 1],
    html: `<svg width="${width}" height="${height}" viewBox="0 0 36 42" aria-hidden="true">
      <path d="M18 2a16 16 0 0 0-16 16c0 10 16 22 16 22s16-12 16-22A16 16 0 0 0 18 2Z" fill="${color}" stroke="#fffaf0" stroke-width="2"/>
      ${sponsored ? '<circle cx="18" cy="17" r="13.5" fill="none" stroke="#f4ce79" stroke-width="1.6"/>' : ""}
      ${detail}</svg>`,
  });
  if (!number) icons.set(key, marker);
  return marker;
}

function clusterIcon(points: MapPoint[]) {
  const counts = new Map<Group, number>();
  for (const point of points) {
    const group = placeGroup(point);
    counts.set(group, (counts.get(group) ?? 0) + 1);
  }
  let dominant: Group = "other";
  for (const { id } of groups) {
    if ((counts.get(id) ?? 0) > (counts.get(dominant) ?? 0)) dominant = id;
  }
  const { color, tint } = groupStyle(dominant);
  const count = points.length;
  const size = count >= 30 ? 54 : count >= 10 ? 47 : count >= 4 ? 40 : 34;
  return L.divIcon({
    className: "taoleia-map-cluster",
    iconSize: [size, size], iconAnchor: [size / 2, size / 2],
    html: `<span aria-hidden="true" style="--cluster-color:${color};--cluster-tint:${tint}">${count}</span>`,
  });
}

const hereIcon = L.divIcon({
  className: "taoleia-map-here",
  iconSize: [18, 18], iconAnchor: [9, 9],
  html: '<span aria-hidden="true"></span>',
});

function position(point: MapPoint): Coordinates { return [point.lat, point.lng]; }

function animateMap() {
  return !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function markerActivation(activate: (keyboard: boolean) => void): L.LeafletEventHandlerFnMap {
  return {
    click: () => activate(false),
    keydown: ({ originalEvent }) => {
      if (originalEvent.key !== "Enter" && originalEvent.key !== " ") return;
      originalEvent.preventDefault();
      originalEvent.stopPropagation();
      if (!originalEvent.repeat) activate(true);
    },
  };
}

const townBounds = L.latLngBounds([37.8452, 15.2728], [37.8576, 15.298]);

export function MapMarkers({ points, stops, selected, nearby, preview, copy, onSelect, onReset, onMapClick }: {
  points: MapPoint[]; stops: MapPoint[]; selected?: { id: number }; nearby: Coordinates | null;
  preview: RefObject<HTMLElement | null>; copy: MapCopy;
  onSelect: (id: number, keyboard: boolean) => void; onReset: () => void; onMapClick: () => void;
}) {
  const map = useMap();
  const [zoom, setZoom] = useState(map.getZoom());
  const townFit = useRef<"initial" | "recenter" | null>("initial");
  const townTimer = useRef<number | undefined>(undefined);
  const tools = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (tools.current) L.DomEvent.disableClickPropagation(tools.current);
  }, []);

  useMapEvents({
    zoomend: () => setZoom(map.getZoom()),
    movestart: () => { townFit.current = null; },
    zoomstart: () => { townFit.current = null; },
    click: onMapClick,
  });

  // Wait for the header or sheet to finish resizing before fitting the town.
  const scheduleTownFit = useCallback(() => {
    window.clearTimeout(townTimer.current);
    if (!townFit.current) return;
    townTimer.current = window.setTimeout(() => {
      const mode = townFit.current;
      townFit.current = null;
      if (mode) map.fitBounds(townBounds, { maxZoom: 16, padding: [24, 16], animate: mode === "recenter" && animateMap() });
    }, 100);
  }, [map]);

  useEffect(() => {
    const observer = new ResizeObserver(() => {
      map.invalidateSize({ animate: false, debounceMoveend: true });
      scheduleTownFit();
    });
    observer.observe(map.getContainer());
    return () => { observer.disconnect(); window.clearTimeout(townTimer.current); };
  }, [map, scheduleTownFit]);

  const selectedPoint = points.find((point) => point.id === selected?.id);
  const stopLabels = useMemo(() => new Map(stops.map((point, index) =>
    [point.id, String(point.routeStop?.number ?? index + 1)])), [stops]);
  const paths = useMemo(() => {
    const days = new Map<number, Coordinates[]>();
    for (const point of stops) {
      const day = point.routeStop?.day ?? 1;
      const path = days.get(day) ?? [];
      path.push(position(point));
      days.set(day, path);
    }
    return [...days].filter(([, path]) => path.length >= 2);
  }, [stops]);
  const clusters = useMemo(() => {
    const background = points.filter(({ id }) => id !== selected?.id && !stopLabels.has(id));
    return zoom >= 17 ? background.map((point) => ({ key: String(point.id), members: [point] }))
      : gridClusters(background, (point) => map.project(position(point), zoom));
  }, [map, points, selected?.id, stopLabels, zoom]);

  useEffect(() => {
    const bounds = L.latLngBounds(stops.map(position));
    if (bounds.isValid()) {
      townFit.current = null;
      map.stop().fitBounds(bounds, { padding: [32, 24], maxZoom: 16, animate: animateMap() });
    }
  }, [map, stops]);

  useEffect(() => {
    if (nearby) {
      townFit.current = null;
      map.stop().setView(nearby, 15, { animate: animateMap() });
    }
  }, [map, nearby]);

  useEffect(() => {
    if (!selectedPoint || !selected) return;
    townFit.current = null;
    const targetZoom = Math.max(17, map.getZoom());
    const offset = (preview.current?.offsetHeight ?? 0) / 2 + 12;
    const target = map.unproject(map.project(position(selectedPoint), targetZoom).add([0, offset]), targetZoom);
    map.stop();
    if (animateMap()) map.flyTo(target, targetZoom, { duration: 0.55 });
    else map.setView(target, targetZoom, { animate: false });
  }, [map, preview, selected, selectedPoint]);

  function marker(point: MapPoint, number?: string) {
    const active = selected?.id === point.id;
    return (
      <Marker key={point.id} position={position(point)} title={point.name} alt={point.name}
        icon={placeIcon(placeGroup(point), active, !!point.sponsored, number)}
        zIndexOffset={active ? 850 : number ? 300 : 0}
        eventHandlers={markerActivation((keyboard) => onSelect(point.id, keyboard))}>
        <Tooltip direction="top" offset={[0, -32]}>{point.name}</Tooltip>
      </Marker>
    );
  }

  return (
    <>
      <div ref={tools} className="map-tools">
        <button type="button" className="map-recenter" aria-label={copy.recenter} title={copy.recenter} onClick={() => {
          map.stop();
          townFit.current = "recenter";
          onReset();
          scheduleTownFit();
        }}>
          <svg viewBox="0 0 24 24" className="map-icon" aria-hidden><path d="M12 2v4m0 12v4M2 12h4m12 0h4m-3 0a7 7 0 1 1-14 0 7 7 0 0 1 14 0Z" /></svg>
          Taormina
        </button>
        <div className="map-zoom">
          <button type="button" aria-label={copy.zoomIn} title={copy.zoomIn} disabled={zoom >= map.getMaxZoom()} onClick={() => map.zoomIn(1, { animate: animateMap() })}>
            <svg viewBox="0 0 24 24" className="map-icon" aria-hidden><path d="M12 5v14M5 12h14" /></svg>
          </button>
          <button type="button" aria-label={copy.zoomOut} title={copy.zoomOut} disabled={zoom <= map.getMinZoom()} onClick={() => map.zoomOut(1, { animate: animateMap() })}>
            <svg viewBox="0 0 24 24" className="map-icon" aria-hidden><path d="M5 12h14" /></svg>
          </button>
        </div>
      </div>

      {nearby && <Marker position={nearby} title={copy.here} alt={copy.here} icon={hereIcon} keyboard={false} zIndexOffset={700}>
        <Tooltip>{copy.here}</Tooltip>
      </Marker>}
      {paths.map(([day, path]) => <Polyline key={day} positions={path} pathOptions={{ color: "#0d6371", weight: 4, dashArray: "7 6" }} />)}
      {clusters.map(({ key, members }) => {
        if (members.length === 1) return marker(members[0]!);
        const bounds = L.latLngBounds(members.map(position));
        const label = `${members.length} ${copy.places.toLocaleLowerCase()}`;
        return <Marker key={`cluster-${key}/${members.length}`} position={bounds.getCenter()} icon={clusterIcon(members)} title={label} alt={label}
          eventHandlers={markerActivation(() => {
            onMapClick();
            map.stop().fitBounds(bounds, { padding: [36, 24], maxZoom: 18, animate: animateMap() });
          })} />;
      })}
      {[...stopLabels].map(([id, number]) => {
        const point = points.find((candidate) => candidate.id === id);
        return point && marker(point, number);
      })}
      {selectedPoint && !stopLabels.has(selectedPoint.id) && marker(selectedPoint)}
    </>
  );
}
