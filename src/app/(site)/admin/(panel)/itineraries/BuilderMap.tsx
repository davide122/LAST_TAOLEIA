"use client";

import "leaflet/dist/leaflet.css";
import L from "leaflet";
import { useEffect } from "react";
import { MapContainer, Marker, Polyline, TileLayer, Tooltip, useMap } from "react-leaflet";
import { TAORMINA, type Coordinates } from "@/features/map/geo";
import type { VisitorItineraryStop } from "@/lib/types";

const tiles = process.env.NEXT_PUBLIC_MAP_TILES_URL || "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
const attribution = process.env.NEXT_PUBLIC_MAP_ATTRIBUTION ||
  '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';
const colors = ["#176b73", "#ad521a", "#356745", "#674e87"];

function FitRoute({ points }: { points: Coordinates[] }) {
  const map = useMap();
  useEffect(() => {
    const fit = () => {
      const container = map.getContainer();
      if (!container.clientWidth || !container.clientHeight) return;
      map.invalidateSize({ pan: false });
      if (points.length) map.fitBounds(points, { padding: [28, 28], maxZoom: 16, animate: false });
    };
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(map.getContainer());
    return () => observer.disconnect();
  }, [map, points]);
  return null;
}

export default function BuilderMap({ stops }: { stops: VisitorItineraryStop[] }) {
  const days = new Map<number, Coordinates[]>();
  const pins = stops.flatMap((stop, index) => {
    if (stop.lat == null || stop.lng == null) return [];
    const point: Coordinates = [stop.lat, stop.lng];
    const path = days.get(stop.day) ?? [];
    path.push(point);
    days.set(stop.day, path);
    return [{ point, index, stop }];
  });
  if (!pins.length) return <p className="rounded-xl bg-sand-50 p-4 text-sm text-lagoon-700">Aggiungi coordinate a una tappa per vederla sulla mappa.</p>;
  return (
    <MapContainer center={TAORMINA} zoom={14} scrollWheelZoom={false} aria-label="Mappa delle tappe"
      className="isolate z-0 h-56 rounded-2xl bg-sand-100">
      <TileLayer attribution={attribution} url={tiles} />
      <FitRoute points={pins.map(({ point }) => point)} />
      {[...days].map(([day, path]) => path.length >= 2 && <Polyline key={day} positions={path}
        pathOptions={{ color: colors[(day - 1) % colors.length], dashArray: "5 7", weight: 3 }} />)}
      {pins.map(({ point, index, stop }) => <Marker key={index} position={point} title={stop.title}
        icon={L.divIcon({ className: "", iconAnchor: [13, 13], iconSize: [26, 26],
          html: `<span class="grid size-full place-items-center rounded-full border-2 border-white text-xs font-bold text-white shadow" style="background:${colors[(stop.day - 1) % colors.length]}">${index + 1}</span>` })}>
        <Tooltip>{stop.title}</Tooltip>
      </Marker>)}
    </MapContainer>
  );
}
