import { describe, expect, it } from "vitest";
import { detectLanguage } from "./language";
import { cardCaption, itineraryText } from "./format";
import type { ActivityCard } from "@/lib/types";

describe("detectLanguage", () => {
  it("recognises the five languages", () => {
    expect(detectLanguage("Ciao, dove posso mangiare il pesce?")).toBe("it");
    expect(detectLanguage("Hi, where can I eat fish tonight?")).toBe("en");
    expect(detectLanguage("Bonjour, où est la plage?")).toBe("fr");
    expect(detectLanguage("Hola, ¿dónde puedo comer?")).toBe("es");
    expect(detectLanguage("Hallo, wo ist der Strand?")).toBe("de");
  });
  it("stays undecided on names or emoji", () => {
    expect(detectLanguage("Isola Bella")).toBeNull();
    expect(detectLanguage("👍")).toBeNull();
  });
});

describe("WhatsApp formatting", () => {
  const card = {
    id: 1, name: "Teatro Antico di Taormina", category: "Siti storici, Teatri", description: "Il teatro greco.", address: "Via del Teatro Greco",
    phone: null, website: null, mapsUrl: "https://maps.google.com/?q=1,2", menu: null, prices: null, openingHours: "9-19", ticketInfo: null,
    offers: null, specialties: null, audioGuideText: null, images: [], lang: "it", reservable: false, partner: true,
  } as ActivityCard;
  it("builds a compact caption with name, first category and directions", () => {
    const c = cardCaption(card);
    expect(c.split("\n")[0]).toBe("*Teatro Antico di Taormina* · Partner");
    expect(c).toContain("Siti storici");
    expect(c).not.toContain("Teatri");
    expect(c).toContain("🧭 https://maps.google.com/?q=1,2");
    expect(c.length).toBeLessThanOrEqual(1024);
  });
  it("numbers itinerary stops", () => {
    const text = itineraryText({ id: 1, title: "Un giorno", description: null, days: 1, totalPrice: 12, stops: [
      { title: "Teatro", day: 1, start: "09:00", end: "10:00", price: 12, duration: null, bookingRequired: false },
      { title: "Duomo", day: 1, start: null, end: null, duration: 30, price: 0, bookingRequired: false },
    ] });
    expect(text).toContain("1. 09:00–10:00 · Teatro · 12 €\n2. 30 min · Duomo · Gratis");
  });
});
