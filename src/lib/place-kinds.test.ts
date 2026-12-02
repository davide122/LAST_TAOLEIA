import { expect, it } from "vitest";
import { isCommercialPlace, PLACE_KINDS, type PlaceKind } from "./place-kinds";

it("classifies every place kind and keeps beach clubs commercial, including the legacy subtype", () => {
  const grouped = { commercial: [] as string[], public: [] as string[] };
  for (const [kind, definition] of Object.entries(PLACE_KINDS)) {
    grouped[definition.commercial ? "commercial" : "public"].push(kind);
    expect(isCommercialPlace(kind as PlaceKind)).toBe(definition.commercial);
  }
  expect(grouped.commercial.sort()).toEqual(["bar", "beach_club", "hotel", "other_business", "restaurant", "shop", "tour", "wellness"]);
  expect(grouped.public.sort()).toEqual(["beach", "church", "editorial", "event", "monument", "museum", "park", "viewpoint"]);
  expect(isCommercialPlace("beach", { beach_type: "lido" })).toBe(true);
  expect(isCommercialPlace("beach", { beach_type: "free" })).toBe(false);
  expect(isCommercialPlace(null)).toBe(false);
});
