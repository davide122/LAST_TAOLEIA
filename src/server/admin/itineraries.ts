import "server-only";
import { auditCollection, auditedTransaction } from "./audit";
import type { AdminSession } from "../auth/session";
import { z } from "zod";
import { query, queryOne, type Tx } from "../db";

const optionalLabel = z.string().trim().max(120).nullish().transform((value) => value || null);
const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Orario non valido (HH:MM)");

export const ItineraryInput = z
  .object({
    title: z.string().trim().min(2, "Il titolo è obbligatorio").max(255),
    description: z.string().trim().max(5000).transform((v) => v || null),
    published: z.boolean().default(false),
    audience: optionalLabel,
    duration_label: optionalLabel,
    days: z.number().int().min(1).max(14),
    cover_image: z
      .union([z.literal(""), z.url("URL copertina non valido").max(255)])
      .transform((v) => v || null),
    stops: z
      .array(
        z
          .object({
            title: z.string().trim().min(1, "Ogni tappa deve avere un titolo").max(255),
            activity_id: z.number().int().positive().max(2147483647).nullish().transform((id) => id ?? null),
            activity_link_manual: z.boolean().default(false),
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

export type ItineraryListItem = { id: number; title: string; days: number; stops: number; published: boolean; updated_at: string | null };

export async function listItineraries(): Promise<ItineraryListItem[]> {
  return query(
    `SELECT i.id, i.title, i.days, i.published, i.updated_at::text,
            (SELECT count(*)::int FROM itinerary_activities a WHERE a.itinerary_id = i.id) AS stops
       FROM itineraries i ORDER BY i.updated_at DESC NULLS LAST, i.id DESC`,
  );
}

export async function itineraryPlaces() {
  return query<{ id: number; name: string }>("SELECT id, name FROM activities ORDER BY name, id");
}

export async function getItinerary(id: number): Promise<(ItineraryInput & { id: number }) | null> {
  const it = await queryOne<Omit<ItineraryInput, "stops"> & { id: number }>(
    `SELECT id, title, description, days, cover_image, published, audience, duration_label FROM itineraries WHERE id = $1`,
    [id],
  );
  if (!it) return null;
  const stops = await query<ItineraryInput["stops"][number]>(
    `SELECT title, day_index, start_time, end_time, description, activity_id, activity_link_manual
       FROM itinerary_activities WHERE itinerary_id = $1 ORDER BY day_index, start_time, id`,
    [id],
  );
  return { ...it, description: it.description, cover_image: it.cover_image, stops };
}

function readStops(tx: Tx, id: number) {
  return tx.query(
    `SELECT title, day_index, start_time, end_time, description, activity_id, activity_link_manual
       FROM itinerary_activities WHERE itinerary_id = $1 ORDER BY day_index, start_time, id`,
    [id],
  );
}

export async function saveItinerary(id: number | null, input: ItineraryInput, actor?: AdminSession): Promise<number> {
  return auditedTransaction(actor, async (tx) => {
    const fields = [input.title, input.description, input.days, input.cover_image, input.published, input.audience, input.duration_label];
    let itineraryId: number;
    let previousStops: Awaited<ReturnType<typeof readStops>> = [];
    if (id === null) {
      const rows = await tx.query<{ id: number }>(
        `INSERT INTO itineraries (title, description, days, cover_image, published, audience, duration_label) VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id`,
        fields,
      );
      itineraryId = rows[0]!.id;
    } else {
      const rows = await tx.query<{ id: number }>(
        `UPDATE itineraries SET title = $1, description = $2, days = $3, cover_image = $4, published = $5, audience = $6, duration_label = $7, updated_at = now()
          WHERE id = $8 RETURNING id`,
        [...fields, id],
      );
      if (!rows[0]) throw new Error("not_found");
      itineraryId = id;
      if (actor) previousStops = await readStops(tx, id);
      await tx.query(`DELETE FROM itinerary_activities WHERE itinerary_id = $1`, [id]);
    }
    if (input.stops.length) {
      await tx.query(
        `INSERT INTO itinerary_activities (itinerary_id, title, day_index, start_time, end_time, description, activity_id, activity_link_manual)
         SELECT $1, stop.title, stop.day_index, stop.start_time, stop.end_time, stop.description,
                CASE WHEN stop.activity_link_manual THEN stop.activity_id ELSE matched.id END, stop.activity_link_manual
           FROM jsonb_to_recordset($2::jsonb) AS stop(title text, day_index int, start_time text, end_time text,
                                                       description text, activity_id int, activity_link_manual boolean)
           LEFT JOIN LATERAL (
             SELECT min(a.id) AS id FROM activities a WHERE lower(a.name) = lower(stop.title)
             HAVING count(*) = 1
           ) matched ON NOT stop.activity_link_manual`,
        [itineraryId, JSON.stringify(input.stops)],
      );
    }
    if (actor) await auditCollection(tx, "itinerary", itineraryId, "stops", previousStops, await readStops(tx, itineraryId));
    return itineraryId;
  });
}

export async function deleteItinerary(id: number, actor?: AdminSession): Promise<void> {
  await auditedTransaction(actor, (tx) => tx.query(`DELETE FROM itineraries WHERE id = $1`, [id]));
}
