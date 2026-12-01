import "server-only";
import { auditedTransaction } from "./audit";
import type { AdminSession } from "../auth/session";
import { z } from "zod";
import { query, queryOne } from "../db";

const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Orario non valido (HH:MM)");

export const ItineraryInput = z
  .object({
    title: z.string().trim().min(2, "Il titolo è obbligatorio").max(255),
    description: z.string().trim().max(5000).transform((v) => v || null),
    days: z.number().int().min(1).max(14),
    cover_image: z
      .union([z.literal(""), z.url("URL copertina non valido").max(255)])
      .transform((v) => v || null),
    stops: z
      .array(
        z
          .object({
            title: z.string().trim().min(1, "Ogni tappa deve avere un titolo").max(255),
            day_index: z.number().int().min(0),
            start_time: time,
            end_time: time,
            description: z.string().trim().max(5000).transform((v) => v || null),
          })
          .refine((s) => s.end_time > s.start_time, { message: "La fine deve essere dopo l'inizio", path: ["end_time"] }),
      )
      .max(100),
  })
  .refine((it) => it.stops.every((s) => s.day_index < it.days), {
    message: "Una tappa è in un giorno che non esiste più",
    path: ["stops"],
  });
export type ItineraryInput = z.infer<typeof ItineraryInput>;

export type ItineraryListItem = { id: number; title: string; days: number; stops: number; updated_at: string | null };

export async function listItineraries(): Promise<ItineraryListItem[]> {
  return query(
    `SELECT i.id, i.title, i.days, i.updated_at::text,
            (SELECT count(*)::int FROM itinerary_activities a WHERE a.itinerary_id = i.id) AS stops
       FROM itineraries i ORDER BY i.updated_at DESC NULLS LAST, i.id DESC`,
  );
}

export async function getItinerary(id: number): Promise<(ItineraryInput & { id: number }) | null> {
  const it = await queryOne<{ id: number; title: string; description: string | null; days: number; cover_image: string | null }>(
    `SELECT id, title, description, days, cover_image FROM itineraries WHERE id = $1`,
    [id],
  );
  if (!it) return null;
  const stops = await query<ItineraryInput["stops"][number]>(
    `SELECT title, day_index, start_time, end_time, description
       FROM itinerary_activities WHERE itinerary_id = $1 ORDER BY day_index, start_time, id`,
    [id],
  );
  return { ...it, description: it.description, cover_image: it.cover_image, stops };
}

export async function saveItinerary(id: number | null, input: ItineraryInput, actor?: AdminSession): Promise<number> {
  return auditedTransaction(actor, async (tx) => {
    let itineraryId: number;
    if (id === null) {
      const rows = await tx.query<{ id: number }>(
        `INSERT INTO itineraries (title, description, days, cover_image) VALUES ($1, $2, $3, $4) RETURNING id`,
        [input.title, input.description, input.days, input.cover_image],
      );
      itineraryId = rows[0]!.id;
    } else {
      const rows = await tx.query<{ id: number }>(
        `UPDATE itineraries SET title = $1, description = $2, days = $3, cover_image = $4, updated_at = now()
          WHERE id = $5 RETURNING id`,
        [input.title, input.description, input.days, input.cover_image, id],
      );
      if (!rows[0]) throw new Error("not_found");
      itineraryId = id;
      await tx.query(`DELETE FROM itinerary_activities WHERE itinerary_id = $1`, [id]);
    }
    if (input.stops.length) {
      await tx.query(
        `INSERT INTO itinerary_activities (itinerary_id, title, day_index, start_time, end_time, description)
         SELECT $1, title, day_index, start_time, end_time, description
           FROM unnest($2::text[], $3::int[], $4::text[], $5::text[], $6::text[])
             AS stop(title, day_index, start_time, end_time, description)`,
        [itineraryId, input.stops.map((s) => s.title), input.stops.map((s) => s.day_index),
          input.stops.map((s) => s.start_time), input.stops.map((s) => s.end_time), input.stops.map((s) => s.description)],
      );
    }
    return itineraryId;
  });
}

export async function deleteItinerary(id: number, actor?: AdminSession): Promise<void> {
  await auditedTransaction(actor, (tx) => tx.query(`DELETE FROM itineraries WHERE id = $1`, [id]));
}
