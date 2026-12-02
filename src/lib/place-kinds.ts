import { z } from "zod";
import { LANGUAGES, LANGUAGE_NAMES, type Lang } from "./i18n";

export type Localized = Record<Lang, string>;
const label = (it: string, en: string, fr: string, es: string, de: string): Localized => ({ it, en, fr, es, de });
const shortText = z.string().trim().min(1).max(240);
const translations = z.partialRecord(z.enum(LANGUAGES), shortText);
export const bookingTime = z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/, "Usa il formato HH:MM");
const YES = label("Sì", "Yes", "Oui", "Sí", "Ja");
const NO = label("No", "No", "Non", "No", "Nein");

type AttributeValue = string | number | boolean | string[] | Partial<Localized>;
export type PlaceAttributes = Record<string, AttributeValue>;
type AttributeField = {
  label: Localized;
  schema: z.ZodType<AttributeValue>;
  input: "localized" | "select" | "multi" | "boolean" | "number" | "time" | "email" | "tel";
  options?: Record<string, Localized>;
  min?: number;
  max?: number;
  private?: boolean;
};

function choice(labels: Localized, options: Record<string, Localized>, multiple = false): AttributeField {
  const values = z.enum(Object.keys(options));
  return { label: labels, options, input: multiple ? "multi" : "select", schema: multiple ? z.array(values).max(Object.keys(options).length) : values };
}

const translated = (labels: Localized): AttributeField => ({ label: labels, input: "localized", schema: translations });
const bool = (labels: Localized): AttributeField => ({ label: labels, input: "boolean", schema: z.boolean() });
const number = (labels: Localized, min: number, max: number): AttributeField =>
  ({ label: labels, input: "number", min, max, schema: z.number().int().min(min).max(max) });

const duration = number(label("Durata (min)", "Duration (min)", "Durée (min)", "Duración (min)", "Dauer (Min.)"), 1, 10_080);
const era = translated(label("Epoca o secolo", "Era or century", "Époque ou siècle", "Época o siglo", "Epoche oder Jahrhundert"));
const history = translated(label("Storia", "History", "Histoire", "Historia", "Geschichte"));
const accessibility = translated(label("Accessibilità", "Accessibility", "Accessibilité", "Accesibilidad", "Barrierefreiheit"));
const photography = bool(label("Fotografie consentite", "Photography allowed", "Photos autorisées", "Fotos permitidas", "Fotografieren erlaubt"));
const access = translated(label("Accesso", "Access", "Accès", "Acceso", "Zugang"));
const cuisine = translated(label("Cucina", "Cuisine", "Cuisine", "Cocina", "Küche"));
const price_range = choice(label("Fascia di prezzo", "Price range", "Gamme de prix", "Rango de precios", "Preisklasse"),
  Object.fromEntries(["€", "€€", "€€€", "€€€€"].map((range) => [range, label(range, range, range, range, range)])));
const dietary_options = choice(label("Opzioni alimentari", "Dietary options", "Options alimentaires", "Opciones alimentarias", "Ernährungsoptionen"), {
  vegetarian: label("Vegetariano", "Vegetarian", "Végétarien", "Vegetariano", "Vegetarisch"),
  vegan: label("Vegano", "Vegan", "Végane", "Vegano", "Vegan"),
  gluten_free: label("Senza glutine", "Gluten-free", "Sans gluten", "Sin gluten", "Glutenfrei"),
}, true);

export const standardFields = {
  opening_hours: "Orari", ticket_info: "Biglietti", prices: "Prezzi", menu: "Menu", specialties: "Specialità", offers: "Offerte",
} as const;
type StandardField = keyof typeof standardFields;
type PlaceKindDefinition = {
  commercial: boolean;
  label: Localized;
  icon: string;
  group: "food" | "leisure" | "stay" | "sights";
  standard: readonly StandardField[];
  fields: Record<string, AttributeField>;
  category: RegExp;
};
const visit = ["opening_hours", "ticket_info"] as const;
const food = ["opening_hours", "prices", "menu", "specialties", "offers"] as const;

export const PLACE_KINDS = {
  monument: { commercial: false, label: label("Monumento", "Monument", "Monument", "Monumento", "Denkmal"), icon: "monument", group: "sights",
    standard: visit, fields: { era, duration, accessibility, photography, history }, category: /monument|archeolog|sit[oi] storic|teatr|palazz/ },
  church: { commercial: false, label: label("Chiesa", "Church", "Église", "Iglesia", "Kirche"), icon: "church", group: "sights",
    standard: visit, fields: { era, accessibility, photography, history }, category: /chies|cattedral|culto|duomo/ },
  museum: { commercial: false, label: label("Museo", "Museum", "Musée", "Museo", "Museum"), icon: "museum", group: "sights",
    standard: visit, fields: { duration, accessibility, photography }, category: /muse[oi]|galleri|mostr/ },
  beach: { commercial: false, label: label("Spiaggia", "Beach", "Plage", "Playa", "Strand"), icon: "beach", group: "leisure",
    standard: ["opening_hours", "prices"], fields: {
      beach_type: choice(label("Tipo di spiaggia", "Beach type", "Type de plage", "Tipo de playa", "Strandtyp"), {
        free: label("Libera", "Public", "Publique", "Pública", "Öffentlich"),
        lido: label("Lido attrezzato", "Beach club", "Plage aménagée", "Club de playa", "Strandbad"),
      }),
      services: choice(label("Servizi", "Amenities", "Services", "Servicios", "Ausstattung"), {
        umbrellas: label("Ombrelloni", "Umbrellas", "Parasols", "Sombrillas", "Sonnenschirme"),
        showers: label("Docce", "Showers", "Douches", "Duchas", "Duschen"),
        toilets: label("Bagni", "Toilets", "Toilettes", "Baños", "Toiletten"),
      }, true), access, accessibility,
    }, category: /spiagg/ },
  viewpoint: { commercial: false, label: label("Belvedere", "Viewpoint", "Point de vue", "Mirador", "Aussichtspunkt"), icon: "viewpoint", group: "sights",
    standard: ["opening_hours"], fields: { access, accessibility }, category: /belveder|panoram/ },
  restaurant: { commercial: true, label: label("Ristorante", "Restaurant", "Restaurant", "Restaurante", "Restaurant"), icon: "restaurant", group: "food",
    standard: food, fields: { cuisine, price_range, dietary_options, accessibility }, category: /ristorant|trattori|osteri|pizzeri|gastronom|\bfood\b/ },
  bar: { commercial: true, label: label("Bar", "Bar", "Bar", "Bar", "Bar"), icon: "bar", group: "food",
    standard: food, fields: { price_range, dietary_options, accessibility }, category: /\bbar\b|caffe|aperitiv|\bpub\b/ },
  hotel: { commercial: true, label: label("Hotel", "Hotel", "Hôtel", "Hotel", "Hotel"), icon: "hotel", group: "stay",
    standard: ["prices", "offers"], fields: {
      stars: number(label("Stelle", "Stars", "Étoiles", "Estrellas", "Sterne"), 1, 5),
      check_in: { label: label("Check-in", "Check-in", "Arrivée", "Entrada", "Check-in"), input: "time", schema: bookingTime },
      check_out: { label: label("Check-out", "Check-out", "Départ", "Salida", "Check-out"), input: "time", schema: bookingTime },
      accessibility,
    }, category: /hotel|alberg|resort|affittacamer|b\s*&\s*b|alloggi|cas[ae] vacanz|lodging|appartament|residence|bed (?:and|&) breakfast|struttur[ae] ricettiv/ },
  tour: { commercial: true, label: label("Tour", "Tour", "Visite guidée", "Visita guiada", "Führung"), icon: "tour", group: "leisure",
    standard: ["opening_hours", "ticket_info", "prices", "offers"], fields: {
      duration, meeting_point: translated(label("Punto di ritrovo", "Meeting point", "Point de rendez-vous", "Punto de encuentro", "Treffpunkt")),
      languages: choice(label("Lingue", "Languages", "Langues", "Idiomas", "Sprachen"),
        Object.fromEntries(LANGUAGES.map((lang) => [lang, label(...localizedLanguageName(lang))])), true),
      accessibility,
    }, category: /\btour\b|escursion|visite guidat|experience|esperienz/ },
  shop: { commercial: true, label: label("Negozio", "Shop", "Boutique", "Tienda", "Geschäft"), icon: "shop", group: "leisure",
    standard: ["opening_hours", "specialties", "offers"], fields: { accessibility }, category: /negoz|shopping|artigian|boutique|souvenir/ },
  park: { commercial: false, label: label("Parco", "Park", "Parc", "Parque", "Park"), icon: "park", group: "sights",
    standard: visit, fields: { accessibility }, category: /parc[oh]|giardin|garden/ },
  wellness: { commercial: true, label: label("Benessere", "Wellness", "Bien-être", "Bienestar", "Wellness"), icon: "wellness", group: "leisure",
    standard: ["opening_hours", "prices", "offers"], fields: { accessibility }, category: /benessere|wellness|\bspa\b|term[ei]/ },
  beach_club: { commercial: true, label: label("Lido attrezzato", "Beach club", "Plage aménagée", "Club de playa", "Strandbad"), icon: "beach", group: "leisure",
    standard: ["opening_hours", "prices", "offers"], fields: { access, accessibility }, category: /\blid[oi]\b|balnear/ },
  other_business: { commercial: true, label: label("Altra attività commerciale", "Other business", "Autre commerce", "Otro negocio", "Sonstiger Betrieb"), icon: "shop", group: "leisure",
    standard: ["opening_hours", "prices", "offers"], fields: { accessibility }, category: /\b(?:aziend|servizi|noleggi)/ },
  editorial: { commercial: false, label: label("Contenuto editoriale", "Editorial guide", "Guide éditorial", "Guía editorial", "Redaktioneller Reiseführer"),
    icon: "viewpoint", group: "sights", standard: [], fields: {}, category: /itinerar|top\s*(?:cinque|5)\b|ispirazion/ },
  event: { commercial: false, label: label("Evento", "Event", "Événement", "Evento", "Veranstaltung"), icon: "event", group: "leisure",
    standard: ["opening_hours", "ticket_info", "prices"], fields: { duration, accessibility }, category: /event|festival|concert|spettacol/ },
} satisfies Record<string, PlaceKindDefinition>;

function localizedLanguageName(lang: Lang): [string, string, string, string, string] {
  return LANGUAGES.map((locale) => new Intl.DisplayNames(locale, { type: "language" }).of(lang) ?? LANGUAGE_NAMES[lang]) as
    [string, string, string, string, string];
}

export type PlaceKind = keyof typeof PLACE_KINDS;
export const PlaceKindSchema = z.enum(Object.keys(PLACE_KINDS) as PlaceKind[]);
/** A beach club may also be represented by the legacy beach subtype. */
export function isCommercialPlace(kind: PlaceKind | null, attributes: PlaceAttributes = {}) {
  return kind !== null && (PLACE_KINDS[kind]?.commercial === true || (kind === "beach" && attributes.beach_type === "lido"));
}

const maxPartySize = number(label("Numero massimo di persone", "Maximum party size", "Taille maximale du groupe", "Tamaño máximo del grupo", "Maximale Gruppengröße"), 1, 100);
const noticeHours = number(label("Preavviso minimo (ore)", "Minimum notice (hours)", "Préavis minimum (heures)", "Antelación mínima (horas)", "Mindestvorlauf (Stunden)"), 0, 8760);

const bookingFields: Record<string, AttributeField> = {
  reservable: bool(label("Prenotabile", "Bookable", "Réservable", "Reservable", "Buchbar")),
  booking_max_party_size: { ...maxPartySize, private: true },
  booking_earliest_time: { label: label("Primo orario prenotabile", "Earliest booking time", "Première heure réservable",
    "Primera hora reservable", "Früheste Buchungszeit"), input: "time", schema: bookingTime, private: true },
  booking_latest_time: { label: label("Ultimo orario prenotabile", "Latest booking time", "Dernière heure réservable",
    "Última hora reservable", "Späteste Buchungszeit"), input: "time", schema: bookingTime, private: true },
  booking_notice_hours: { ...noticeHours, private: true },
  booking_email: { label: label("Email prenotazioni", "Booking email", "E-mail de réservation", "Correo de reservas", "Buchungs-E-Mail"),
    input: "email", schema: z.email().max(254), private: true },
  booking_phone: { label: label("Telefono prenotazioni", "Booking phone", "Téléphone de réservation", "Teléfono de reservas", "Buchungstelefon"),
    input: "tel", schema: z.string().trim().regex(/^\+?[\d ().-]{5,35}$/, "Telefono non valido"), private: true },
};

export function guessPlaceKind(category: string | null) {
  const normalized = (category ?? "").normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
  const parts = normalized.split(/\s*[,;/|–—-]\s*/);
  for (const part of parts) {
    if (PLACE_KINDS.editorial.category.test(part)) continue;
    // A lido has its own layout even when described as a spiaggia attrezzata.
    if (PLACE_KINDS.beach_club.category.test(part)) return "beach_club";
    const kind = (Object.keys(PLACE_KINDS) as PlaceKind[])
      .find((kind) => kind !== "editorial" && PLACE_KINDS[kind].category.test(part));
    if (kind) return kind;
  }
  if (PLACE_KINDS.editorial.category.test(normalized)) return "editorial";
}

export function fieldsForKind(kind: PlaceKind | null): Record<string, AttributeField> {
  return { ...(kind ? PLACE_KINDS[kind].fields : {}), ...bookingFields };
}

export function usesStandardField(kind: PlaceKind | null, field: StandardField) {
  return !kind || (PLACE_KINDS[kind].standard as readonly StandardField[]).includes(field);
}

export function attributeSchema(kind: PlaceKind | null) {
  return z.object(Object.fromEntries(Object.entries(fieldsForKind(kind)).map(([key, field]) => [key, field.schema.optional()])))
    .refine(({ booking_earliest_time, booking_latest_time }) =>
      typeof booking_earliest_time !== "string" || typeof booking_latest_time !== "string" || booking_earliest_time <= booking_latest_time,
    { path: ["booking_latest_time"], message: "L’ultimo orario deve essere uguale o successivo al primo." });
}

export function placeFacts(kind: PlaceKind | null, attributes: unknown, lang: Lang) {
  const parsed = attributeSchema(kind).safeParse(attributes);
  if (!parsed.success) return [];
  return Object.entries(fieldsForKind(kind)).flatMap(([key, field]) => {
    const raw = parsed.data[key];
    if (field.private || raw === undefined) return [];
    let value: string;
    if (typeof raw === "boolean") value = (raw ? YES : NO)[lang];
    else if (Array.isArray(raw)) value = raw.map((entry) => field.options?.[entry]?.[lang] ?? entry).join(", ");
    else if (typeof raw === "object") value = raw[lang] ?? raw.it ?? "";
    else value = field.options?.[raw]?.[lang] ?? String(raw);
    return value ? [{ label: field.label[lang], value }] : [];
  }).slice(0, 6);
}
