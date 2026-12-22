import { isCommercialPlace, type PlaceAttributes, type PlaceKind } from "./place-kinds";

/** Anchors of the card editor's steps; the checklist links to them. */
export const EDITOR_SECTIONS = {
  what: "cosa",
  where: "dove",
  text: "testo",
  practical: "pratiche",
  photos: "foto",
  contacts: "contatti",
  translations: "traduzioni",
} as const;
export type EditorSection = (typeof EDITOR_SECTIONS)[keyof typeof EDITOR_SECTIONS];

export type ReadinessInput = {
  name: string | null;
  kind: PlaceKind | null;
  category: string | null;
  address: string | null;
  phone_number: string | null;
  opening_hours: string | null;
  description: string | null;
  audio_guide_text: string | null;
  attributes: PlaceAttributes;
  images: { url: string; description: string | null; is_main: boolean }[];
  /** Coordinates are stored, or the Maps link carries them. */
  hasPosition: boolean;
  /** Languages with a translation (en, fr, es, de). */
  translations?: string[];
};

export type ReadinessItem = { key: string; label: string; help: string; ok: boolean; required: boolean; section: EditorSection };

/** Minimum length of the text Taoleia speaks from, description and guide text together. */
export const MIN_TEXT = 120;
const TRANSLATIONS = ["en", "fr", "es", "de"];
/** Kinds that are not a place on the map. */
const WITHOUT_POSITION: (PlaceKind | null)[] = ["editorial", "event"];

const filled = (value: string | null | undefined) => Boolean(value?.trim());

/** What a card needs before it goes live (required) and what makes it better (recommended). Plain Italian for operators. */
export function activityReadiness(card: ReadinessInput): ReadinessItem[] {
  const text = (card.audio_guide_text?.trim().length ?? 0) + (card.description?.trim().length ?? 0);
  const images = card.images.filter((image) => image.url.trim());
  const commercial = isCommercialPlace(card.kind, card.attributes);
  const missingLangs = TRANSLATIONS.filter((lang) => !card.translations?.includes(lang));
  const items: ReadinessItem[] = [
    { key: "name", label: "Nome", help: "Scrivi il nome del luogo.", ok: filled(card.name), required: true, section: EDITOR_SECTIONS.what },
    { key: "kind", label: "Tipo di luogo", help: "Scegli il tipo: decide quali informazioni chiedere.", ok: card.kind !== null, required: true, section: EDITOR_SECTIONS.what },
    {
      key: "text", label: "Testo per Taoleia",
      help: text ? `Il testo è troppo corto (${text} caratteri, ne servono almeno ${MIN_TEXT}).` : "Scrivi cosa deve raccontare Taoleia: risponde solo con questo testo.",
      ok: text >= MIN_TEXT, required: true, section: EDITOR_SECTIONS.text,
    },
  ];
  if (!WITHOUT_POSITION.includes(card.kind)) items.push({
    key: "position", label: "Posizione sulla mappa", help: "Incolla il link di Google Maps del luogo e salva.",
    ok: card.hasPosition, required: true, section: EDITOR_SECTIONS.where,
  });
  items.push(
    { key: "image", label: "Almeno una foto", help: "Carica una foto del luogo.", ok: images.length > 0, required: true, section: EDITOR_SECTIONS.photos },
    {
      key: "alt", label: "Descrizione delle foto", help: "Per ogni foto scrivi in breve cosa si vede.",
      ok: images.length > 0 && images.every((image) => filled(image.description)), required: true, section: EDITOR_SECTIONS.photos,
    },
    { key: "category", label: "Categoria", help: "Aiuta i visitatori a trovare la scheda.", ok: filled(card.category), required: false, section: EDITOR_SECTIONS.what },
  );
  if (!WITHOUT_POSITION.includes(card.kind)) items.push({ key: "address", label: "Indirizzo", help: "Taoleia lo usa per dire dove si trova.", ok: filled(card.address), required: false, section: EDITOR_SECTIONS.where });
  if (commercial) items.push(
    { key: "phone", label: "Telefono", help: "Mostrato ai visitatori e nelle richieste di prenotazione.", ok: filled(card.phone_number), required: card.attributes.reservable === true, section: EDITOR_SECTIONS.contacts },
    { key: "hours", label: "Orari di apertura", help: "Senza orari Taoleia non sa dire quando è aperto.", ok: filled(card.opening_hours), required: false, section: EDITOR_SECTIONS.practical },
  );
  if (card.translations) items.push({
    key: "translations", label: "Traduzioni", help: missingLangs.length ? `Mancano: ${missingLangs.join(", ")}. Puoi tradurre in automatico e poi rileggere.` : "Tutte le lingue presenti.",
    ok: missingLangs.length === 0, required: false, section: EDITOR_SECTIONS.translations,
  });
  return items;
}

export const missingRequired = (items: ReadinessItem[]) => items.filter((item) => item.required && !item.ok);

/** True when a Google Maps link carries "@lat,lng" or a "!3d…!4d…" pair. */
export function mapsLinkHasCoordinates(url: string | null | undefined) {
  return Boolean(url && (/@-?\d+(?:\.\d+)?,-?\d+(?:\.\d+)?/.test(url) || /!3d-?\d+(?:\.\d+)?!4d-?\d+(?:\.\d+)?/.test(url)));
}
