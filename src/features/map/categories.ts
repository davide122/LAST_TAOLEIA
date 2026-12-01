import type { Lang } from "@/lib/i18n";

export const groups = [
  { id: "food", labels: ["Mangiare", "Eat", "Manger", "Comer", "Essen"], color: "#b64727", icon: "M5 3v6a3 3 0 0 0 6 0V3M8 3v18m11-18c-2 2-3 5-3 9h3m0-9v18" },
  { id: "leisure", labels: ["Tempo libero", "Leisure", "Loisirs", "Ocio", "Freizeit"], color: "#724b96", icon: "M3 9h18l-2 12H5L3 9Zm5 1V7a4 4 0 1 1 8 0v3" },
  { id: "stay", labels: ["Dormire", "Stay", "Dormir", "Dormir", "Übernachten"], color: "#2c5e93", icon: "M3 18V6m18 12v-6a2 2 0 0 0-2-2h-7v6M3 16h18M6 9h3v3H6z" },
  { id: "sights", labels: ["Cosa vedere", "Sights", "À voir", "Qué ver", "Sehenswertes"], color: "#147665", icon: "m3 8 9-5 9 5H3Zm0 13h18M6 11v7m6-7v7m6-7v7" },
  { id: "services", labels: ["Servizi", "Services", "Services", "Servicios", "Service"], color: "#98621a", icon: "M9 3h6v6h6v6h-6v6H9v-6H3V9h6V3Z" },
  { id: "other", labels: ["Altro", "Other", "Autres", "Otros", "Sonstiges"], color: "#53636a", icon: "M12 11v6m0-10h.01M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z" },
] as const;
export type Group = (typeof groups)[number]["id"];

export const categories: { id: string; group: Group; labels: readonly string[]; aliases: string[] }[] = [
  { id: "restaurants", group: "food", labels: ["Ristoranti", "Restaurants", "Restaurants", "Restaurantes", "Restaurants"], aliases: ["ristorante", "ristoranti", "trattorie", "osterie", "gastronomia", "degustazioni", "enoteche", "street food"] },
  { id: "pizza", group: "food", labels: ["Pizzerie", "Pizzerias", "Pizzerias", "Pizzerías", "Pizzerien"], aliases: ["pizzeria", "pizzerie"] },
  { id: "icecream", group: "food", labels: ["Gelaterie", "Ice cream", "Glaciers", "Heladerías", "Eisdielen"], aliases: ["gelateria", "gelaterie", "granite", "pasticcerie"] },
  { id: "bars", group: "food", labels: ["Bar", "Bars & cafés", "Bars et cafés", "Bares y cafés", "Bars und Cafés"], aliases: ["bar", "caffe", "cocktail bar", "pub", "aperitivi"] },
  { id: "shopping", group: "leisure", labels: ["Shopping", "Shopping", "Shopping", "Compras", "Shopping"], aliases: ["shopping", "negozi", "artigianato", "boutique", "souvenir"] },
  { id: "entertainment", group: "leisure", labels: ["Intrattenimento", "Entertainment", "Loisirs", "Entretenimiento", "Unterhaltung"], aliases: ["intrattenimento", "divertimento", "eventi", "spiagge", "spiaggia", "lidi", "lido", "escursioni", "attivita", "vita notturna", "taormina di notte", "sport", "etna", "escursioni etna"] },
  { id: "wellness", group: "leisure", labels: ["Benessere", "Wellness", "Bien-être", "Bienestar", "Wellness"], aliases: ["benessere", "spa", "centri benessere"] },
  { id: "hotels", group: "stay", labels: ["Hotel", "Hotels", "Hôtels", "Hoteles", "Hotels"], aliases: ["hotel", "alberghi", "albergo", "resort", "strutture ricettive", "alloggi"] },
  { id: "bnb", group: "stay", labels: ["B&B", "B&Bs", "Chambres d’hôtes", "B&B", "B&Bs"], aliases: ["b&b", "b & b", "bed and breakfast", "bed & breakfast", "affittacamere"] },
  { id: "apartments", group: "stay", labels: ["Appartamenti", "Apartments", "Appartements", "Apartamentos", "Ferienwohnungen"], aliases: ["appartamento", "appartamenti", "case vacanza", "casa vacanze", "case vacanze", "residence"] },
  { id: "churches", group: "sights", labels: ["Chiese", "Churches", "Églises", "Iglesias", "Kirchen"], aliases: ["chiesa", "chiese", "luoghi di culto", "cattedrali"] },
  { id: "archaeology", group: "sights", labels: ["Siti archeologici", "Archaeology", "Archéologie", "Arqueología", "Archäologie"], aliases: ["sito archeologico", "siti archeologici", "archeologia", "sito storico", "siti storici", "teatri"] },
  { id: "monuments", group: "sights", labels: ["Monumenti", "Monuments", "Monuments", "Monumentos", "Denkmäler"], aliases: ["monumento", "monumenti", "palazzi storici", "piazze", "panorami", "giardini", "parchi"] },
  { id: "museums", group: "sights", labels: ["Musei", "Museums", "Musées", "Museos", "Museen"], aliases: ["museo", "musei", "mostre", "gallerie"] },
  { id: "bus", group: "services", labels: ["Fermate bus", "Bus stops", "Arrêts de bus", "Paradas de autobús", "Bushaltestellen"], aliases: ["bus", "autobus", "fermate bus", "fermate autobus", "fermata bus", "stazione autobus", "trasporti", "funivia"] },
  { id: "parking", group: "services", labels: ["Parcheggi", "Parking", "Parkings", "Aparcamientos", "Parkplätze"], aliases: ["parcheggi", "parcheggio", "autorimessa"] },
  { id: "pharmacy", group: "services", labels: ["Farmacie", "Pharmacies", "Pharmacies", "Farmacias", "Apotheken"], aliases: ["farmacia", "farmacie"] },
  { id: "hospital", group: "services", labels: ["Ospedale", "Hospital", "Hôpital", "Hospital", "Krankenhaus"], aliases: ["ospedale", "ospedali", "pronto soccorso", "guardia medica"] },
  { id: "train", group: "services", labels: ["Stazione", "Train station", "Gare", "Estación", "Bahnhof"], aliases: ["stazione", "stazione ferroviaria", "treni"] },
  { id: "taxi", group: "services", labels: ["Taxi", "Taxi", "Taxi", "Taxi", "Taxi"], aliases: ["taxi", "posteggio taxi"] },
];

export function normalizeMap(value: string) {
  return value.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim().replace(/\s+/g, " ");
}

const byAlias = new Map(categories.flatMap((category) => category.aliases.map((alias) => [alias, category] as const)));

export function mapCategory(category: string | null) {
  return byAlias.get(normalizeMap(category ?? ""));
}

export function translatedLabel(labels: readonly string[], lang: Lang) {
  const index = { it: 0, en: 1, fr: 2, es: 3, de: 4 }[lang];
  return labels[index] ?? labels[0];
}

export function groupStyle(group: Group) {
  return groups.find(({ id }) => id === group)!;
}
