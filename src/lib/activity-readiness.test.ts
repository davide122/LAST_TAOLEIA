import { describe, expect, it } from "vitest";
import { activityReadiness, mapsLinkHasCoordinates, missingRequired, type ReadinessInput } from "./activity-readiness";

const complete: ReadinessInput = {
  name: "Teatro Antico", kind: "monument", category: "Monumenti", address: "Via del Teatro Greco, 1", phone_number: null,
  opening_hours: null, description: null, audio_guide_text: "Il teatro guarda il mare e l'Etna. ".repeat(5), attributes: {},
  images: [{ url: "https://example.test/a.jpg", description: "La cavea", is_main: true }], hasPosition: true, translations: ["en", "fr", "es", "de"],
};

describe("activityReadiness", () => {
  it("lets a complete card go live", () => {
    expect(missingRequired(activityReadiness(complete))).toEqual([]);
  });

  it("lists what blocks publishing in plain words", () => {
    const missing = missingRequired(activityReadiness({ ...complete, kind: null, audio_guide_text: "Corto", images: [], hasPosition: false }));
    expect(missing.map((item) => item.key)).toEqual(["kind", "text", "position", "image", "alt"]);
    expect(missing.find((item) => item.key === "text")?.help).toContain("troppo corto");
  });

  it("needs alt text on every photo", () => {
    const items = activityReadiness({ ...complete, images: [...complete.images, { url: "https://example.test/b.jpg", description: " ", is_main: false }] });
    expect(missingRequired(items).map((item) => item.key)).toEqual(["alt"]);
  });

  it("does not ask editorial guides for a map position", () => {
    expect(activityReadiness({ ...complete, kind: "editorial", hasPosition: false }).some((item) => item.key === "position")).toBe(false);
  });

  it("requires a phone only for reservable businesses and recommends translations", () => {
    const shop = activityReadiness({ ...complete, kind: "restaurant", translations: ["en"] });
    expect(shop.find((item) => item.key === "phone")).toMatchObject({ ok: false, required: false });
    expect(shop.find((item) => item.key === "translations")).toMatchObject({ ok: false, required: false, help: expect.stringContaining("fr, es, de") });
    const bookable = activityReadiness({ ...complete, kind: "restaurant", attributes: { reservable: true } });
    expect(missingRequired(bookable).map((item) => item.key)).toEqual(["phone"]);
  });

  it("reads coordinates from Google Maps links", () => {
    expect(mapsLinkHasCoordinates("https://www.google.com/maps/place/X/@37.85,15.28,17z")).toBe(true);
    expect(mapsLinkHasCoordinates("https://www.google.com/maps/place/X/data=!3d37.85!4d15.28")).toBe(true);
    expect(mapsLinkHasCoordinates("https://maps.app.goo.gl/abc")).toBe(false);
    expect(mapsLinkHasCoordinates(null)).toBe(false);
  });
});
