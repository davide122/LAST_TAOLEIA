import { distanceInKm } from "@/features/map/geo";
import type { Lang } from "./i18n";

export const travelModes = ["walk", "car", "bus", "boat", "cable_car", "train"] as const;
export type TravelMode = (typeof travelModes)[number];
export const difficulties = ["easy", "moderate", "demanding"] as const;
export type Difficulty = (typeof difficulties)[number];
export type Travel = { mode: TravelMode | null; minutes: number | null; text: string | null };
export type Coordinates = { lat: number; lng: number };

export function coordinates(lat: number | null | undefined, lng: number | null | undefined): Coordinates | null {
  return typeof lat === "number" && typeof lng === "number" && Math.abs(lat) <= 90 && Math.abs(lng) <= 180 ? { lat, lng } : null;
}

export function estimateTravel(from: Coordinates | null, to: Coordinates | null): Travel | null {
  if (!from || !to) return null;
  const km = distanceInKm([from.lat, from.lng], to);
  const walk = km < 1.5;
  return { mode: walk ? "walk" : "car", minutes: Math.round(km * 60 / (walk ? 4.5 : 30)), text: null };
}

export function priceEstimate(prices: readonly (number | null | undefined)[]) {
  let cents = 0;
  let priced = 0;
  for (const price of prices) {
    if (price == null) continue;
    cents += Math.round(price * 100);
    priced++;
  }
  return { total: priced ? cents / 100 : null, incomplete: priced < prices.length };
}

export function euro(price: number, lang: Lang) {
  return new Intl.NumberFormat(lang, { style: "currency", currency: "EUR", minimumFractionDigits: 0, maximumFractionDigits: 2 }).format(price);
}

export function safeHttpUrl(value: string | null | undefined): string | null {
  if (!value || !/^https?:\/\//i.test(value.trim())) return null;
  try {
    const url = new URL(value.trim());
    return !url.username && !url.password ? url.href : null;
  } catch {
    return null;
  }
}
