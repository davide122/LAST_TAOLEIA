import { LANGUAGES, type Lang } from "@/lib/i18n";
import { PLACE_KINDS } from "@/lib/place-kinds";
import type { MapPoint } from "@/lib/types";

export const groups = [
  { id: "food", labels: ["Mangiare", "Eat & drink", "Manger", "Comer", "Essen"], color: "#a3412b", tint: "#f6e5dc", icon: "M5 3v6a3 3 0 0 0 6 0V3M8 3v18m11-18c-2 2-3 5-3 9h3m0-9v18" },
  { id: "beach", labels: ["Spiagge", "Beaches", "Plages", "Playas", "Strände"], color: "#177383", tint: "#e1eff0", icon: "M3 11a9 9 0 0 1 18 0H3Zm9 0v7m-9 3c3-4 5 4 9 0s6 4 9 0" },
  { id: "culture", labels: ["Cultura", "Culture", "Culture", "Cultura", "Kultur"], color: "#815626", tint: "#f1e7d5", icon: "m3 8 9-5 9 5H3Zm0 13h18M6 11v7m6-7v7m6-7v7" },
  { id: "nature", labels: ["Natura", "Nature", "Nature", "Naturaleza", "Natur"], color: "#356745", tint: "#e6ede0", icon: "m2 20 7-11 5 7 3-4 5 8H2Zm13-14a2 2 0 1 0 4 0 2 2 0 1 0-4 0Z" },
  { id: "experience", labels: ["Esperienze", "Experiences", "Expériences", "Experiencias", "Erlebnisse"], color: "#674e87", tint: "#ede7f3", icon: "M12 22A10 10 0 1 0 12 2a10 10 0 0 0 0 20Zm4-14-2 6-6 2 2-6 6-2Z" },
  { id: "shopping", labels: ["Shopping", "Shopping", "Shopping", "Compras", "Shopping"], color: "#844574", tint: "#f3e5ec", icon: "M3 9h18l-2 12H5L3 9Zm5 1V7a4 4 0 1 1 8 0v3" },
  { id: "stay", labels: ["Dormire", "Stay", "Dormir", "Dormir", "Übernachten"], color: "#3d5e8b", tint: "#e5ebf4", icon: "M3 18V6m18 12v-6a2 2 0 0 0-2-2h-7v6M3 16h18M6 9h3v3H6z" },
  { id: "events", labels: ["Eventi", "Events", "Événements", "Eventos", "Veranstaltungen"], color: "#982d48", tint: "#f6e7ea", icon: "M4 5h16v15H4Zm0 5h16M8 3v4m8-4v4m-4 6v4m-2-2h4" },
  { id: "other", labels: ["Altro", "Other", "Autres", "Otros", "Sonstiges"], color: "#526368", tint: "#e6eaea", icon: "M12 11v6m0-10h.01M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z" },
] as const;
export type Group = (typeof groups)[number]["id"];

type Category = { id: string; group: Group; labels: readonly string[] };

const categories: (Category & { aliases: string[] })[] = [
  { id: "restaurants", group: "food", labels: ["Ristoranti", "Restaurants", "Restaurants", "Restaurantes", "Restaurants"], aliases: ["ristorante", "ristoranti", "trattorie", "osterie", "gastronomia", "degustazioni", "enoteche", "street food"] },
  { id: "pizza", group: "food", labels: ["Pizzerie", "Pizzerias", "Pizzerias", "Pizzerías", "Pizzerien"], aliases: ["pizzeria", "pizzerie"] },
  { id: "icecream", group: "food", labels: ["Gelaterie", "Ice cream", "Glaciers", "Heladerías", "Eisdielen"], aliases: ["gelateria", "gelaterie", "granite", "pasticcerie"] },
  { id: "bars", group: "food", labels: ["Bar", "Bars & cafés", "Bars et cafés", "Bares y cafés", "Bars und Cafés"], aliases: ["bar", "caffe", "cocktail bar", "pub", "aperitivi"] },
  { id: "shopping", group: "shopping", labels: ["Shopping", "Shopping", "Shopping", "Compras", "Shopping"], aliases: ["shopping", "negozi", "artigianato", "boutique", "souvenir"] },
  { id: "entertainment", group: "experience", labels: ["Intrattenimento", "Entertainment", "Loisirs", "Entretenimiento", "Unterhaltung"], aliases: ["intrattenimento", "divertimento", "attivita", "vita notturna", "taormina di notte", "sport"] },
  { id: "wellness", group: "experience", labels: ["Benessere", "Wellness", "Bien-être", "Bienestar", "Wellness"], aliases: ["benessere", "spa", "centri benessere"] },
  { id: "hotels", group: "stay", labels: ["Hotel", "Hotels", "Hôtels", "Hoteles", "Hotels"], aliases: ["hotel", "alberghi", "albergo", "resort", "strutture ricettive", "alloggi"] },
  { id: "bnb", group: "stay", labels: ["B&B", "B&Bs", "Chambres d’hôtes", "B&B", "B&Bs"], aliases: ["b&b", "b & b", "bed and breakfast", "bed & breakfast", "affittacamere"] },
  { id: "apartments", group: "stay", labels: ["Appartamenti", "Apartments", "Appartements", "Apartamentos", "Ferienwohnungen"], aliases: ["appartamento", "appartamenti", "case vacanza", "casa vacanze", "case vacanze", "residence"] },
  { id: "churches", group: "culture", labels: ["Chiese", "Churches", "Églises", "Iglesias", "Kirchen"], aliases: ["chiesa", "chiese", "luoghi di culto", "cattedrali"] },
  { id: "archaeology", group: "culture", labels: ["Siti archeologici", "Archaeology", "Archéologie", "Arqueología", "Archäologie"], aliases: ["sito archeologico", "siti archeologici", "archeologia", "sito storico", "siti storici", "teatri"] },
  { id: "monuments", group: "culture", labels: ["Monumenti", "Monuments", "Monuments", "Monumentos", "Denkmäler"], aliases: ["monumento", "monumenti", "palazzi storici", "piazze"] },
  { id: "museums", group: "culture", labels: ["Musei", "Museums", "Musées", "Museos", "Museen"], aliases: ["museo", "musei", "mostre", "gallerie"] },
  { id: "bus", group: "other", labels: ["Fermate bus", "Bus stops", "Arrêts de bus", "Paradas de autobús", "Bushaltestellen"], aliases: ["bus", "autobus", "fermate bus", "fermate autobus", "fermata bus", "stazione autobus", "trasporti", "funivia"] },
  { id: "parking", group: "other", labels: ["Parcheggi", "Parking", "Parkings", "Aparcamientos", "Parkplätze"], aliases: ["parcheggi", "parcheggio", "autorimessa"] },
  { id: "pharmacy", group: "other", labels: ["Farmacie", "Pharmacies", "Pharmacies", "Farmacias", "Apotheken"], aliases: ["farmacia", "farmacie"] },
  { id: "hospital", group: "other", labels: ["Ospedale", "Hospital", "Hôpital", "Hospital", "Krankenhaus"], aliases: ["ospedale", "ospedali", "pronto soccorso", "guardia medica"] },
  { id: "train", group: "other", labels: ["Stazione", "Train station", "Gare", "Estación", "Bahnhof"], aliases: ["stazione", "stazione ferroviaria", "treni"] },
  { id: "taxi", group: "other", labels: ["Taxi", "Taxi", "Taxi", "Taxi", "Taxi"], aliases: ["taxi", "posteggio taxi"] },
];

export function normalizeMap(value: string) {
  return value.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim().replace(/\s+/g, " ");
}

const byAlias = new Map(categories.flatMap((category) => category.aliases.map((alias) => [alias, category] as const)));

// Match on word starts so compound labels work without turning "barocco" into a bar.
const fallbackRules: readonly [Group, RegExp][] = [
  ["beach", /\b(?:spiagg\w*|lid[oi]|isola bella|balnear\w*|beach(?:es)?)\b/],
  ["experience", /\b(?:tours?|experienc\w*|esperienz\w*|escursion\w*|git[ae]|wine|cooking|visite? guidat\w*|laborator\w*|wellness|benessere|spa)\b/],
  ["events", /\b(?:event[oi]|festival|concert\w*|spettacol\w*|sagr[ae])\b/],
  ["food", /\b(?:ristorant\w*|pizzer\w*|food|gustare|gelater\w*|bar|caffe|trattor\w*|oster\w*|gastronom\w*|pasticcer\w*|street food|pub|aperitiv\w*)\b/],
  ["stay", /\b(?:hotels?|alberg\w*|cas[ae] vacanz[ae]|apartments?|appartament\w*|b\s*&\s*b|bed (?:and|&) breakfast|resort|affittacamer\w*)\b/],
  ["shopping", /\b(?:shopping|ceramic\w*|souvenirs?|negoz\w*|artigian\w*|boutiques?)\b/],
  ["culture", /\b(?:chies\w*|muse[oi]|sit[oi] storic\w*|archeolog\w*|teatr\w*|palazz\w*|port[ae]|monument\w*|cattedral\w*|duom[oi]|unesco)\b/],
  ["nature", /\b(?:parc[oh]\w*|natur\w*|viewpoints?|belveder\w*|panoram\w*|giardin\w*|riserve?|etna)\b/],
];

const kindGroups = {
  restaurant: "food", bar: "food", beach: "beach", beach_club: "beach",
  monument: "culture", church: "culture", museum: "culture",
  viewpoint: "nature", park: "nature", shop: "shopping", tour: "experience",
  wellness: "experience", hotel: "stay", event: "events", other_business: "other", editorial: "culture",
} satisfies Record<keyof typeof PLACE_KINDS, Group>;

const byKind = new Map(Object.entries(PLACE_KINDS).map(([id, kind]) => [
  id, { id, group: kindGroups[id as keyof typeof PLACE_KINDS], labels: LANGUAGES.map((lang) => kind.label[lang]) },
]));

export function translatedLabel(labels: readonly string[], lang: Lang) {
  return labels[LANGUAGES.indexOf(lang)] ?? labels[0];
}

export function groupStyle(group: Group) {
  return groups.find(({ id }) => id === group)!;
}


export function mapPlaceCategory(point: Pick<MapPoint, "kind" | "category">): Category | undefined {
  const kind = point.kind && byKind.get(point.kind);
  if (kind) return kind;
  const name = normalizeMap(point.category ?? "");
  const exact = byAlias.get(name);
  if (exact) return exact;
  const match = fallbackRules.find(([, rule]) => rule.test(name));
  return match && { id: `group-${match[0]}`, group: match[0], labels: groupStyle(match[0]).labels };
}

export function placeGroup(point: Pick<MapPoint, "kind" | "category">): Group {
  return mapPlaceCategory(point)?.group ?? "other";
}
