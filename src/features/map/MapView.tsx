"use client";

import "leaflet/dist/leaflet.css";
import L from "leaflet";
import { useEffect, useState } from "react";
import { MapContainer, Marker, Popup, TileLayer } from "react-leaflet";
import { STRINGS, type Lang } from "@/lib/i18n";
import type { MapPoint } from "@/lib/types";

const TAORMINA: [number, number] = [37.8516, 15.2853];

// A self-contained SVG pin: Leaflet's default icon images break under bundlers.
const pin = L.divIcon({
  className: "",
  iconSize: [28, 36],
  iconAnchor: [14, 36],
  popupAnchor: [0, -32],
  html: `<svg width="28" height="36" viewBox="0 0 28 36" xmlns="http://www.w3.org/2000/svg"><path d="M14 0C6.3 0 0 6.2 0 13.9 0 24.3 14 36 14 36s14-11.7 14-22.1C28 6.2 21.7 0 14 0z" fill="#e3742e"/><circle cx="14" cy="14" r="5.5" fill="#fef9f0"/></svg>`,
});

export default function MapView({ lang, onAsk }: { lang: Lang; onAsk: (name: string) => void }) {
  const t = STRINGS[lang];
  const [points, setPoints] = useState<MapPoint[] | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    fetch(`/api/activities/map?lang=${lang}`, { signal: controller.signal })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))))
      .then((data: { points: MapPoint[] }) => setPoints(data.points))
      .catch((err) => {
        if (!controller.signal.aborted) {
          console.error("[map]", err);
          setFailed(true);
        }
      });
    return () => controller.abort();
  }, [lang]);

  return (
    <div className="relative size-full overflow-hidden rounded-3xl">
      <MapContainer center={TAORMINA} zoom={15} className="size-full" scrollWheelZoom>
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        {points?.map((p) => (
          <Marker key={p.id} position={p.position} icon={pin}>
            <Popup>
              <div className="min-w-44 text-lagoon-900">
                {p.category && <p className="text-[10px] font-semibold uppercase tracking-wider text-terracotta-600">{p.category}</p>}
                <p className="font-display text-base leading-tight">{p.name}</p>
                {p.address && <p className="mt-1 text-xs opacity-70">{p.address}</p>}
                <button
                  type="button"
                  onClick={() => onAsk(p.name)}
                  className="mt-2 rounded-full bg-terracotta-500 px-3 py-1 text-xs font-medium text-white"
                >
                  {t.askAbout}
                </button>
              </div>
            </Popup>
          </Marker>
        ))}
      </MapContainer>
      {(points === null || failed) && (
        <div className="pointer-events-none absolute inset-x-0 top-3 z-[1000] mx-auto w-fit rounded-full bg-lagoon-900/80 px-4 py-2 text-sm text-sand-50">
          {failed ? t.error : t.mapLoading}
        </div>
      )}
    </div>
  );
}
