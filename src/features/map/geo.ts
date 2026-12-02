import type { MapPoint } from "@/lib/types";

export type Coordinates = [lat: number, lng: number];

export const TAORMINA: Coordinates = [37.8516, 15.2853];
const DAY_TRIP_KM = 25;

export function splitMapPlaces<T extends { lat: number; lng: number }>(points: readonly T[]) {
  const local: T[] = [];
  const trips: { point: T; km: number }[] = [];
  for (const point of points) {
    const km = distanceInKm(TAORMINA, point);
    if (km > DAY_TRIP_KM) trips.push({ point, km });
    else local.push(point);
  }
  return { local, trips };
}


export function distanceInKm(from: Coordinates, point: { lat: number; lng: number }) {
  const radians = Math.PI / 180;
  const [lat, lng] = from;
  const haversine = Math.sin((point.lat - lat) * radians / 2) ** 2
    + Math.cos(lat * radians) * Math.cos(point.lat * radians) * Math.sin((point.lng - lng) * radians / 2) ** 2;
  return 12_742 * Math.asin(Math.sqrt(Math.min(1, haversine)));
}

export function directionsUrl(point: MapPoint) {
  const query = new URLSearchParams({ api: "1", destination: `${point.lat},${point.lng}`, travelmode: "walking" });
  return `https://www.google.com/maps/dir/?${query}`;
}

export function gridClusters<T>(
  points: T[],
  project: (point: T) => { x: number; y: number },
  cell = 54,
) {
  const clusters = new Map<string, T[]>();
  for (const point of points) {
    const { x, y } = project(point);
    const key = `${Math.floor(x / cell)}:${Math.floor(y / cell)}`;
    const group = clusters.get(key);
    if (group) group.push(point);
    else clusters.set(key, [point]);
  }
  return [...clusters].map(([key, members]) => ({ key, members }));
}
