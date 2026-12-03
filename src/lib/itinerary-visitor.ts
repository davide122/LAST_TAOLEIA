import { latLngFromMapsUrl } from "@/server/activities/text";
import { coordinates, estimateTravel, priceEstimate, safeHttpUrl } from "./itinerary";
import type { ItineraryInput, ItineraryPlace, ItineraryStopInput } from "./itinerary-input";
import { publicSlug } from "./public-links";
import type { VisitorItinerary, VisitorItineraryStop } from "./types";

export type LinkedItineraryPlace = Pick<ItineraryPlace,
  "id" | "name" | "address" | "latitude" | "longitude" | "google_maps_url" | "image" | "opening_hours"> & { baseName?: string };

export type VisitorItineraryHeader = Pick<ItineraryInput,
  "title" | "description" | "days" | "day_titles" | "duration_label" | "best_time" | "difficulty" | "notes" | "cover_image">;

export function stopCoordinates(stop: Pick<ItineraryStopInput, "latitude" | "longitude">, place?: LinkedItineraryPlace) {
  if (!place) return coordinates(stop.latitude, stop.longitude);
  const fromUrl = latLngFromMapsUrl(place.google_maps_url);
  return coordinates(place.latitude, place.longitude) ?? (fromUrl && coordinates(...fromUrl));
}

export function toVisitorStop(stop: ItineraryStopInput, place?: LinkedItineraryPlace): VisitorItineraryStop {
  const point = stopCoordinates(stop, place);
  const image = safeHttpUrl(place ? place.image : stop.image_url);
  const link = place ? null : safeHttpUrl(stop.link_url);
  const address = place ? place.address : stop.address;
  const hours = stop.opening_hours || place?.opening_hours;
  const travel = { mode: stop.travel_mode, minutes: stop.travel_minutes, text: stop.travel_to_next };
  return {
    title: place?.name ?? stop.title, day: stop.day_index + 1, start: stop.start_time, end: stop.end_time,
    duration: stop.duration_minutes, price: stop.price_eur, bookingRequired: stop.booking_required,
    ...(place && { activityId: place.id, activitySlug: publicSlug(place.id, place.baseName ?? place.name) }),
    ...(stop.description && { description: stop.description }),
    ...(stop.price_note && { priceNote: stop.price_note }), ...(hours && { openingHours: hours }),
    ...(stop.tip && { tip: stop.tip }),
    ...((travel.mode || travel.minutes !== null || travel.text) && { travel }),
    ...(image && { image }), ...(link && { link }), ...(address && { address }), ...point,
  };
}

export function toVisitorItinerary(
  itinerary: VisitorItineraryHeader, id: number, stops: VisitorItineraryStop[],
): VisitorItinerary {
  return {
    id, title: itinerary.title, description: itinerary.description, days: itinerary.days, dayTitles: itinerary.day_titles,
    durationLabel: itinerary.duration_label, bestTime: itinerary.best_time, difficulty: itinerary.difficulty,
    notes: itinerary.notes, cover: safeHttpUrl(itinerary.cover_image),
    totalPrice: priceEstimate(stops.map(({ price }) => price)).total, stops: withEstimatedTravel(stops),
  };
}

export function withEstimatedTravel(stops: VisitorItineraryStop[]): VisitorItineraryStop[] {
  return stops.map((stop, index) => {
    const next = stops[index + 1];
    if (stop.travel || stop.day !== next?.day) return stop;
    const estimate = estimateTravel(coordinates(stop.lat, stop.lng), coordinates(next.lat, next.lng));
    return estimate ? { ...stop, travel: estimate } : stop;
  });
}
