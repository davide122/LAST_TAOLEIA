import { afterEach, expect, it, vi } from "vitest";
import { coordinatesFromMapsUrl } from "./coordinates";

afterEach(() => { vi.unstubAllGlobals(); });

it("follows a Google short link once and reads the place pin, not the camera", async () => {
  const fetchMock = vi.fn(async () => new Response(null, { status: 302, headers: {
    location: "https://www.google.com/maps/place/Teatro/@37.85,15.27,15z/data=!8m2!3d37.8523175!4d15.2921343" } }));
  vi.stubGlobal("fetch", fetchMock);
  expect(await coordinatesFromMapsUrl("https://maps.app.goo.gl/QWB3okKJJU4d64T39")).toEqual([37.8523175, 15.2921343]);
  expect(fetchMock).toHaveBeenCalledTimes(1);
});

it("never fetches links outside Google", async () => {
  const fetchMock = vi.fn();
  vi.stubGlobal("fetch", fetchMock);
  expect(await coordinatesFromMapsUrl("https://evil.example/maps")).toBeNull();
  expect(await coordinatesFromMapsUrl("http://maps.app.goo.gl/x")).toBeNull();
  expect(fetchMock).not.toHaveBeenCalled();
});
