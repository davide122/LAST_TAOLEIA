import { z } from "zod";
import { difficulties, safeHttpUrl, travelModes } from "./itinerary";
import type { PlaceKind } from "./place-kinds";

const optionalText = (limit: number) => z.string().trim().max(limit).nullish().transform((value) => value || null);
const optionalNumber = (schema: z.ZodNumber) => schema.nullish().transform((value) => value ?? null);
const optionalUrl = (limit: number) => optionalText(limit).refine((value) => !value || safeHttpUrl(value), "Inserisci un URL http o https valido");
const time = z.union([z.literal(""), z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Orario non valido (HH:MM)")])
  .nullish().transform((value) => value || null);
const minutes = optionalNumber(z.number().int().min(0).max(2_147_483_647));

export const ItineraryStopInput = z.object({
  title: z.string().trim().min(1, "Ogni tappa deve avere un titolo").max(255),
  activity_id: optionalNumber(z.number().int().positive().max(2_147_483_647)),
  activity_link_manual: z.boolean().default(false),
  day_index: z.number().int().min(0),
  position: optionalNumber(z.number().int().min(0).max(2_147_483_647)),
  start_time: time,
  end_time: time,
  description: optionalText(5000),
  duration_minutes: minutes,
  price_eur: optionalNumber(z.number().min(0).max(999999.99))
    .refine((value) => value === null || Math.round(value * 100) / 100 === value, "Usa al massimo due decimali"),
  price_note: optionalText(500),
  opening_hours: optionalText(1000),
  tip: optionalText(2000),
  booking_required: z.boolean().default(false),
  travel_to_next: optionalText(500),
  travel_mode: z.enum(travelModes).nullish().transform((value) => value ?? null),
  travel_minutes: minutes,
  address: optionalText(500),
  latitude: optionalNumber(z.number().min(-90).max(90)),
  longitude: optionalNumber(z.number().min(-180).max(180)),
  image_url: optionalUrl(2048),
  link_url: optionalUrl(2048),
}).refine((stop) => !stop.start_time || !stop.end_time || stop.end_time > stop.start_time, {
  message: "La fine deve essere dopo l'inizio", path: ["end_time"],
}).refine((stop) => (stop.latitude === null) === (stop.longitude === null), {
  message: "Inserisci entrambe le coordinate", path: ["latitude"],
});

export const ItineraryInput = z.object({
  title: z.string().trim().min(2, "Il titolo è obbligatorio").max(255),
  description: optionalText(5000),
  published: z.boolean().default(false),
  audience: optionalText(120),
  duration_label: optionalText(120),
  days: z.number().int().min(1).max(14),
  day_titles: z.array(optionalText(120)).max(14).default([]),
  cover_image: optionalUrl(255),
  best_time: optionalText(120),
  difficulty: z.enum(difficulties).nullish().transform((value) => value ?? null),
  notes: optionalText(5000),
  stops: z.array(ItineraryStopInput).max(100),
}).refine((itinerary) => itinerary.stops.every((stop) => stop.day_index < itinerary.days), {
  message: "Una tappa è in un giorno che non esiste più", path: ["stops"],
}).refine((itinerary) => itinerary.day_titles.length <= itinerary.days, {
  message: "C'è un titolo per un giorno che non esiste più", path: ["day_titles"],
});
export type ItineraryInput = z.infer<typeof ItineraryInput>;
export type ItineraryStopInput = z.infer<typeof ItineraryStopInput>;

export type ItineraryPlace = {
  id: number; name: string; category: string | null; kind: PlaceKind | null;
  address: string | null; latitude: number | null; longitude: number | null;
  google_maps_url: string | null; image: string | null; photos?: string[];
  opening_hours: string | null; published: boolean;
};
