import { describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import type { ActivityCard } from "@/lib/types";
import { cardFacts, introInstructions } from "./intro";

const card: ActivityCard = {
  id: 1, name: "Bar Capriccio", category: "Bar", description: "Granite artigianali con vista sulla baia.",
  address: "Via Roma 1", phone: "+39 333 0000000", website: "https://example.com", mapsUrl: "https://maps.app.goo.gl/x",
  menu: null, prices: "da 5 €", openingHours: "8-24", ticketInfo: null, offers: null, specialties: "Granita al pistacchio",
  audioGuideText: null, images: [], lang: "it", reservable: false, partner: true, availability: { status: "full" },
};

describe("cardFacts", () => {
  it("gives the model the story of the place, never contacts, links or sponsorship", () => {
    const facts = cardFacts(card);
    expect(facts).toContain("Granita al pistacchio");
    expect(facts).toContain("Reported today: full");
    expect(facts).not.toMatch(/333|example\\.com|goo\\.gl|partner|8-24/i);
  });
});

describe("introInstructions", () => {
  it("pins the language and the moment", () => {
    const p = introInstructions("de", "Saturday, 20:40 (evening).");
    expect(p).toContain("in German only");
    expect(p).toContain("Saturday, 20:40");
  });
});
