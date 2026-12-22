import { describe, expect, it } from "vitest";
import { ActivityInput } from "./activities";
import { ItineraryInput } from "./itineraries";
import { PasswordSchema } from "./people";

const activity = { name: "Isola Bella", images: [] };

describe("ActivityInput", () => {
  it("turns empty strings into null so the database stores NULL, not ''", () => {
    const r = ActivityInput.parse({ ...activity, description: "  ", email: "" });
    expect(r.description).toBeNull();
    expect(r.email).toBeNull();
    // The editor sends null for an empty contact email (new cards and cards loaded without one).
    expect(ActivityInput.parse({ ...activity, email: null }).email).toBeNull();
  });
  it("rejects a bad image URL and names the field", () => {
    const r = ActivityInput.safeParse({ ...activity, images: [{ url: "not a url", description: null, is_main: true }] });
    expect(r.success).toBe(false);
    expect(r.error?.issues[0]?.path).toEqual(["images", 0, "url"]);
  });
  it("requires a name", () => {
    expect(ActivityInput.safeParse({ name: " ", images: [] }).success).toBe(false);
  });
});

describe("ItineraryInput", () => {
  const base = { title: "Taormina in un giorno", description: "", days: 1, cover_image: "" };
  const stop = { title: "Teatro Antico", day_index: 0, start_time: "09:00", end_time: "10:30", description: "" };
  it("accepts a valid day", () => {
    expect(ItineraryInput.safeParse({ ...base, stops: [stop] }).success).toBe(true);
  });
  it("rejects a stop that ends before it starts", () => {
    expect(ItineraryInput.safeParse({ ...base, stops: [{ ...stop, end_time: "08:00" }] }).success).toBe(false);
  });
  it("rejects a stop on a day that does not exist", () => {
    expect(ItineraryInput.safeParse({ ...base, stops: [{ ...stop, day_index: 1 }] }).success).toBe(false);
  });
  it("rejects malformed times", () => {
    expect(ItineraryInput.safeParse({ ...base, stops: [{ ...stop, start_time: "9:00" }] }).success).toBe(false);
  });
});

describe("PasswordSchema", () => {
  it("requires length, letters and digits", () => {
    expect(PasswordSchema.safeParse("short1").success).toBe(false);
    expect(PasswordSchema.safeParse("onlyletterslong").success).toBe(false);
    expect(PasswordSchema.safeParse("taormina-2026-etna").success).toBe(true);
  });
});
