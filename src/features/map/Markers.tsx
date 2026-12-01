"use client";

import L from "leaflet";
import { useEffect, useMemo, useState } from "react";
import { Circle, CircleMarker, Marker, Polyline, Tooltip, useMap, useMapEvents } from "react-leaflet";
import type { MapPoint } from "@/lib/types";
import { groupStyle, mapPlaceCategory, placeIcons, type Group } from "./categories";
import { gridClusters, type Coordinates } from "./geo";

const icons = new Map<string, L.DivIcon>();

function placeIcon(group: Group, selected: boolean, number?: string, kind?: MapPoint["kind"]) {
  const key = `${group}/${kind ?? ""}/${selected}/${number ?? ""}`;
  const cached = icons.get(key);
  if (cached) return cached;
  const { color, icon } = groupStyle(group);
  const size = selected ? 42 : 32;
  const detail = number
    ? `<text x="16" y="21" fill="white" text-anchor="middle" font-family="sans-serif" font-size="${number.length > 3 ? 10 : 14}" font-weight="700">${number}</text>`
    : `<path d="${kind ? placeIcons[kind] ?? icon : icon}" transform="translate(6 6) scale(.83)" fill="none" stroke="white" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/>`;
  const marker = L.divIcon({
    className: "taoleia-map-marker",
    iconSize: [size, size + 8], iconAnchor: [size / 2, size + 8],
    html: `<svg width="${size}" height="${size + 8}" viewBox="0 0 32 40" aria-hidden="true"><path d="M16 1a15 15 0 0 0-15 15c0 11 15 23 15 23s15-12 15-23A15 15 0 0 0 16 1Z" fill="${color}" stroke="white" stroke-width="1.5"/>${detail}</svg>`,
  });
  if (!number) icons.set(key, marker);
  return marker;
}

function clusterIcon(count: number) {
  return L.divIcon({
    className: "taoleia-map-cluster",
    iconSize: [38, 38], iconAnchor: [19, 19], html: String(count),
  });
}

function position(point: MapPoint): Coordinates { return [point.lat, point.lng]; }

export function MapMarkers({ points, stops, selected, nearby, radius, hereLabel, onSelect }: {
  points: MapPoint[]; stops: MapPoint[]; selected?: number; nearby: Coordinates | null; radius: number;
  hereLabel: string; onSelect: (id: number) => void;
}) {
  const map = useMap();
  const [zoom, setZoom] = useState(map.getZoom());
  useMapEvents({ zoomend: () => setZoom(map.getZoom()) });
  useEffect(() => {
    map.attributionControl.setPosition("topright");
    const observer = new ResizeObserver(() => map.invalidateSize({ pan: false, debounceMoveend: true }));
    observer.observe(map.getContainer());
    return () => observer.disconnect();
  }, [map]);

  const selectedPoint = points.find((point) => point.id === selected);
  const stopLabels = useMemo(() => {
    const numbers = new Map<number, string>();
    stops.forEach((point, index) => {
      const current = numbers.get(point.id);
      if (!current) numbers.set(point.id, String(index + 1));
    });
    return numbers;
  }, [stops]);
  const clusters = useMemo(() => {
    const background = points.filter(({ id }) => id !== selected && !stopLabels.has(id));
    return zoom >= 17 ? background.map((point) => ({ key: String(point.id), members: [point] }))
      : gridClusters(background, (point) => map.project(position(point), zoom));
  }, [map, points, selected, stopLabels, zoom]);

  useEffect(() => {
    const bounds = L.latLngBounds(stops.map(position));
    if (bounds.isValid()) map.fitBounds(bounds, { paddingTopLeft: [28, 38], paddingBottomRight: [28, 110], maxZoom: 16 });
  }, [map, stops]);

  useEffect(() => {
    if (!nearby) return;
    const animate = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    map.setView(nearby, 15, { animate });
  }, [map, nearby]);

  useEffect(() => {
    if (!selectedPoint) return;
    const animate = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const zoom = Math.max(17, map.getZoom());
    const offset = window.matchMedia("(max-width: 767px)").matches ? map.getSize().y * 0.19 : 0;
    const center = map.unproject(map.project(position(selectedPoint), zoom).add([0, offset]), zoom);
    if (animate) map.flyTo(center, zoom, { duration: 0.55 });
    else map.setView(center, zoom, { animate: false });
  }, [map, selectedPoint]);

  function marker(point: MapPoint, number?: string) {
    const isSelected = selected === point.id;
    return (
      <Marker key={point.id} position={position(point)} title={point.name} alt={point.name}
        icon={placeIcon(mapPlaceCategory(point)?.group ?? "other", isSelected, number, point.kind)}
        zIndexOffset={isSelected ? 800 : number ? 300 : 0}
        eventHandlers={{ click: () => onSelect(point.id) }}>
        <Tooltip direction="top" offset={[0, -30]}>{point.name}</Tooltip>
      </Marker>
    );
  }

  return (
    <>
      {nearby && <>
        <Circle center={nearby} radius={radius * 1000} pathOptions={{ color: "#2863a0", weight: 1, fillOpacity: 0.07 }} />
        <CircleMarker center={nearby} radius={7} pathOptions={{ color: "white", weight: 2, fillColor: "#2863a0", fillOpacity: 1 }}>
          <Tooltip>{hereLabel}</Tooltip>
        </CircleMarker>
      </>}
      {stops.length >= 2 && <Polyline positions={stops.map(position)} pathOptions={{ color: "#0d6371", weight: 4, dashArray: "7 6" }} />}
      {clusters.map(({ key, members }) => {
        if (members.length === 1) return marker(members[0]!);
        const bounds = L.latLngBounds(members.map(position));
        return <Marker key={`cluster-${key}`} position={bounds.getCenter()} icon={clusterIcon(members.length)}
          title={String(members.length)} eventHandlers={{
            click: () => map.fitBounds(bounds, { paddingTopLeft: [40, 50], paddingBottomRight: [40, 110], maxZoom: 18 }),
          }} />;
      })}
      {[...stopLabels].map(([id, number]) => {
        const point = points.find((candidate) => candidate.id === id);
        return point && marker(point, number);
      })}
      {selectedPoint && !stopLabels.has(selectedPoint.id) && marker(selectedPoint)}
    </>
  );
}
