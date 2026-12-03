import { describe, expect, it } from "vitest";
import { zodFieldErrors } from "@/features/admin/action-state";
import { italianValidation } from "@/server/admin/validation";
import { ItineraryInput, ItineraryStopInput } from "./itinerary-input";
import { estimateTravel, priceEstimate, safeHttpUrl } from "./itinerary";

describe("itinerary input", () => {
  it("accepts a free stop without a fixed time, a free price and an editable transfer", () => {
    const stop = ItineraryStopInput.parse({
      day_index: 0, title: "Corso Umberto", activity_link_manual: true, start_time: "", end_time: null,
      price_eur: 0, duration_minutes: 25, travel_mode: "walk", travel_minutes: 10, latitude: 37.85, longitude: 15.28,
    });
    expect(stop).toMatchObject({
      activity_id: null, activity_link_manual: true, start_time: null, end_time: null, price_eur: 0, duration_minutes: 25,
      travel_mode: "walk", travel_minutes: 10, latitude: 37.85, longitude: 15.28, booking_required: false,
    });
    expect(ItineraryStopInput.parse({ day_index: 0, title: "Duomo", end_time: "19:00", price_eur: 14.99 }).price_eur).toBe(14.99);
  });

  it("reports Italian, index-addressable validation errors for malformed stops", () => {
    const result = ItineraryInput.safeParse({ title: "Taormina", days: 1, stops: [
      { title: "Prima", day_index: 0, start_time: "09:00", end_time: "08:00", price_eur: 10.001, latitude: 37 },
      { title: "Seconda", day_index: 0, travel_mode: "plane", travel_minutes: -2, link_url: "javascript:alert(1)" },
    ] }, italianValidation);
    expect(result.success).toBe(false);
    if (!result.success) expect(zodFieldErrors(result.error)).toMatchObject({
      "stops.0.end_time": "La fine deve essere dopo l'inizio", "stops.0.price_eur": "Usa al massimo due decimali",
      "stops.0.latitude": "Inserisci entrambe le coordinate", "stops.1.travel_mode": expect.any(String),
      "stops.1.travel_minutes": expect.any(String), "stops.1.link_url": "Inserisci un URL http o https valido",
    });
    expect(ItineraryStopInput.safeParse({ title: "Sosta", day_index: 0, price_eur: -1 }).success).toBe(false);
  });
});

describe("itinerary estimates", () => {
  it("sums cents and distinguishes missing prices from free stops", () => {
    expect(priceEstimate([0.1, 0.2, 0, null])).toEqual({ total: 0.3, incomplete: true });
    expect(priceEstimate([0])).toEqual({ total: 0, incomplete: false });
    expect(priceEstimate([null, undefined])).toEqual({ total: null, incomplete: true });
    expect(priceEstimate([])).toEqual({ total: null, incomplete: false });
  });

  it("estimates walking and driving with the expected distance threshold", () => {
    const origin = { lat: 0, lng: 0 };
    expect(estimateTravel(origin, { lat: 0, lng: 0.013 })).toEqual({ mode: "walk", minutes: 19, text: null });
    expect(estimateTravel(origin, { lat: 0, lng: 0.014 })).toEqual({ mode: "car", minutes: 3, text: null });
    expect(estimateTravel(origin, null)).toBeNull();
  });

  it("only exposes HTTP and HTTPS URLs with no embedded credentials", () => {
    expect(safeHttpUrl(" https://example.com/info ")).toBe("https://example.com/info");
    expect(safeHttpUrl("https://secret@example.com/info")).toBeNull();
    expect(safeHttpUrl("javascript:alert(1)")).toBeNull();
    expect(safeHttpUrl("//example.com/info")).toBeNull();
  });
});
