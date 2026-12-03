import { ITINERARY, type Lang } from "./i18n";
import { euro, priceEstimate, safeHttpUrl } from "./itinerary";
import type { VisitorItinerary } from "./types";

export function itineraryDisplay(itinerary: VisitorItinerary, lang: Lang) {
  const copy = ITINERARY[lang];
  const price = priceEstimate(itinerary.stops.map((stop) => stop.price));
  const total = itinerary.totalPrice ?? price.total;
  return {
    duration: itinerary.durationLabel || copy.days(itinerary.days),
    difficulty: itinerary.difficulty && copy.difficulty[itinerary.difficulty],
    bestTime: itinerary.bestTime,
    price: total == null ? null : euro(total, lang),
    incomplete: total != null && price.incomplete,
    cover: safeHttpUrl(itinerary.cover) ?? itinerary.stops.find((stop) => safeHttpUrl(stop.image))?.image,
    canMap: itinerary.stops.some((stop) => stop.lat != null && stop.lng != null),
  };
}
