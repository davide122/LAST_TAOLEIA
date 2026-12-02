import { describe, expect, it } from "vitest";
import { splitMapPlaces, TAORMINA } from "./geo";

describe("splitMapPlaces", () => {
  it("keeps local places in list order and gives each day trip a distance from Taormina", () => {
    const taormina = { id: 1, lat: TAORMINA[0], lng: TAORMINA[1] };
    const nearby = { id: 2, lat: 37.779, lng: 15.242 };
    const siracusa = { id: 3, lat: 37.0755, lng: 15.2866 };
    const palermo = { id: 4, lat: 38.1157, lng: 13.3615 };
    const { local, trips } = splitMapPlaces([taormina, siracusa, nearby, palermo]);
    expect(local).toEqual([taormina, nearby]);
    expect(trips.map(({ point }) => point)).toEqual([siracusa, palermo]);
    expect(trips[0].km).toBeCloseTo(86.3, 1);
    expect(trips[1].km).toBeGreaterThan(150);
  });

  it("splits places on either side of the 25 km threshold", () => {
    const inside = { lat: TAORMINA[0] + 0.224, lng: TAORMINA[1] };
    const outside = { lat: TAORMINA[0] + 0.226, lng: TAORMINA[1] };
    expect(splitMapPlaces([outside, inside])).toMatchObject({
      local: [inside], trips: [{ point: outside }],
    });
    expect(splitMapPlaces([])).toEqual({ local: [], trips: [] });
  });
});
