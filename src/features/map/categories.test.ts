import { describe, expect, it } from "vitest";
import type { MapPoint } from "@/lib/types";
import { mapPlaceCategory, placeGroup, type Group } from "./categories";

describe("visitor map groups", () => {
  it.each<[Group, string[]]>([
    ["food", ["Ristorante panoramico", "Pizzeria / Food", "Dove gustare", "Gelaterìa", "Cocktail BAR"]],
    ["beach", ["Spiagge e lidi", "Lido attrezzato", "Riserva Isola Bella"]],
    ["culture", ["Chiese barocche", "Museo e Musei", "Siti storici", "Parco archeologico di Naxos",
      "Teatro antico", "Palazzo Corvaja", "Porta Messina"]],
    ["nature", ["Parco urbano", "Natura e sentieri", "Scenic viewpoint", "Belvedere sul mare", "Giardini"]],
    ["shopping", ["Shopping e artigianato", "Ceramiche siciliane", "Souvenir"]],
    ["experience", ["Tour gastronomico", "Experience", "Escursioni sull’Etna", "Wine tasting", "Cooking class"]],
    ["stay", ["Hotel sul mare", "Casa vacanze", "Apartment", "B & B"]],
    ["events", ["Eventi culturali", "Festival", "Concerti e spettacoli"]],
    ["other", ["Barocco siciliano", "Farmacia", "Categoria sconosciuta"]],
  ])("recognizes %s in legacy labels", (group, labels) => {
    for (const category of labels) expect(placeGroup({ category }), category).toBe(group);
  });

  it.each<[MapPoint["kind"], Group]>([
    ["restaurant", "food"], ["bar", "food"], ["beach", "beach"], ["beach_club", "beach"],
    ["monument", "culture"], ["church", "culture"], ["museum", "culture"], ["viewpoint", "nature"],
    ["park", "nature"], ["shop", "shopping"], ["tour", "experience"], ["wellness", "experience"],
    ["hotel", "stay"], ["event", "events"], ["other_business", "other"],
  ])("uses the explicit %s kind ahead of a conflicting category", (kind, group) => {
    expect(placeGroup({ kind, category: "Lido attrezzato" })).toBe(group);
  });

  it("preserves exact subcategory labels and handles missing categories", () => {
    expect(mapPlaceCategory({ kind: null, category: "  Fermate   bus " })?.id).toBe("bus");
    expect(placeGroup({ kind: null, category: null })).toBe("other");
  });
});
