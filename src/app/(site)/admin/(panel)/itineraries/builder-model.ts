import { coordinates, priceEstimate } from "@/lib/itinerary";
import { toVisitorStop, withEstimatedTravel } from "@/lib/itinerary-visitor";
import type { ItineraryPlace, ItineraryStopInput } from "@/lib/itinerary-input";
import { latLngFromMapsUrl } from "@/server/activities/text";

export type DraftStop = { key: string; stop: ItineraryStopInput };
export type DropTarget = { day: number; key?: string; after?: boolean };
export type DragItem = { kind: "place"; id: number } | { kind: "stop"; key: string };

export const blankStop: ItineraryStopInput = {
  title: "", activity_id: null, activity_link_manual: true, day_index: 0, position: null,
  start_time: null, end_time: null, description: null, duration_minutes: null, price_eur: null,
  price_note: null, opening_hours: null, tip: null, booking_required: false, travel_to_next: null,
  travel_mode: null, travel_minutes: null, address: null, latitude: null, longitude: null, image_url: null, link_url: null,
};

export function insertStop(stops: DraftStop[], entry: DraftStop, target: DropTarget) {
  if (entry.key === target.key) return stops;
  const next = stops.filter(({ key }) => key !== entry.key);
  const targetIndex = target.key ? next.findIndex(({ key }) => key === target.key) : -1;
  const followingDay = next.findIndex(({ stop }) => stop.day_index > target.day);
  const index = targetIndex >= 0 ? targetIndex + Number(!!target.after) : followingDay >= 0 ? followingDay : next.length;
  next.splice(index, 0, { ...entry, stop: { ...entry.stop, day_index: target.day } });
  return next;
}

export function assignPositions(stops: DraftStop[]) {
  const positions = new Map<number, number>();
  return stops.map(({ stop }) => {
    const position = positions.get(stop.day_index) ?? 0;
    positions.set(stop.day_index, position + 1);
    return { ...stop, position };
  });
}

export function parseCoordinates(value: string) {
  const match = /^\s*([+-]?\d+(?:\.\d+)?)\s*,\s*([+-]?\d+(?:\.\d+)?)\s*$/.exec(value);
  if (match) return coordinates(Number(match[1]), Number(match[2]));
  if (!/^https?:\/\//i.test(value.trim())) return null;
  const point = latLngFromMapsUrl(value);
  return point && coordinates(...point);
}

const clockMinutes = (time: string) => {
  const [hours, mins] = time.split(":").map(Number);
  return hours * 60 + mins;
};

export function inspectStops(entries: DraftStop[], places: ReadonlyMap<number, ItineraryPlace>) {
  const visitorStops = withEstimatedTravel(entries.map(({ stop }) => toVisitorStop(stop, places.get(stop.activity_id ?? 0))));
  const warnings = new Set<string>();
  const intervals = new Map<number, { start: number; end: number }[]>();
  let walking = 0;
  entries.forEach(({ stop }, index) => {
    const place = places.get(stop.activity_id ?? 0);
    const visitor = visitorStops[index];
    const label = visitor.title || `Tappa ${index + 1}`;
    if (place && !place.published) warnings.add(`${label} · attività nascosta`);
    if (visitor.lat === undefined) warnings.add(`${label} · coordinate mancanti`);
    if (visitorStops[index + 1]?.day === visitor.day && visitor.travel?.mode === "walk") walking += visitor.travel.minutes ?? 0;
    const start = stop.start_time ? clockMinutes(stop.start_time) : null;
    const end = stop.end_time ? clockMinutes(stop.end_time)
      : start !== null && stop.duration_minutes !== null ? start + stop.duration_minutes : null;
    const previous = intervals.get(visitor.day) ?? [];
    if (start !== null && previous.some((time) => start < time.end && (end ?? start + 1) > time.start)) {
      warnings.add(`${label} · orari sovrapposti`);
    }
    const preceding = entries[index - 1]?.stop;
    if (start !== null && preceding?.day_index === stop.day_index) {
      const precedingEnd = preceding.end_time ? clockMinutes(preceding.end_time)
        : preceding.start_time && preceding.duration_minutes !== null
          ? clockMinutes(preceding.start_time) + preceding.duration_minutes : null;
      if (precedingEnd !== null && start < precedingEnd) warnings.add(`${label} · inizia prima che finisca la tappa precedente`);
    }
    if (start !== null && end !== null && end > start) {
      previous.push({ start, end });
      intervals.set(visitor.day, previous);
    }
    const hours = /^\s*((?:[01]?\d|2[0-3]):[0-5]\d)\s*[-–—]\s*((?:[01]?\d|2[0-3]):[0-5]\d)\s*$/.exec(visitor.openingHours ?? "");
    if (hours) {
      const [opening, closing] = [clockMinutes(hours[1]), clockMinutes(hours[2])];
      if (opening < closing && ((start !== null && (start < opening || start >= closing)) || (end !== null && (end <= opening || end > closing)))) {
        warnings.add(`${label} · fuori orario di apertura`);
      }
    }
  });
  return { visitorStops, warnings: [...warnings], walking, price: priceEstimate(visitorStops.map(({ price }) => price)) };
}
