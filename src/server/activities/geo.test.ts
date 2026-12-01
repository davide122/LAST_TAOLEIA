import { describe, expect, it, vi } from "vitest";
import { resolveCoordinates } from "./geo";

describe("resolveCoordinates", () => {
  it("reads coordinates straight from a full URL without any network call", async () => {
    const spy = vi.spyOn(globalThis, "fetch");
    expect(await resolveCoordinates("https://www.google.com/maps/place/X/@37.85,15.29,17z")).toEqual([37.85, 15.29]);
    expect(spy).not.toHaveBeenCalled();
  });

  it("follows a short link's redirect to the coordinates", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(null, { status: 302, headers: { location: "https://www.google.it/maps/place/Taormina/@37.8521889,15.2859768,17z" } }),
    );
    expect(await resolveCoordinates("https://maps.app.goo.gl/abc123")).toEqual([37.8521889, 15.2859768]);
  });

  it("never fetches hosts other than Google Maps", async () => {
    const spy = vi.spyOn(globalThis, "fetch");
    spy.mockClear();
    expect(await resolveCoordinates("https://169.254.169.254/latest/meta-data")).toBeNull();
    expect(await resolveCoordinates("http://maps.app.goo.gl/abc")).toBeNull();
    expect(spy).not.toHaveBeenCalled();
  });
});
