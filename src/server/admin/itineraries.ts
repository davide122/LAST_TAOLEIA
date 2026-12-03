import "server-only";
import { auditCollection, auditedTransaction } from "./audit";
import type { AdminSession } from "../auth/session";
import { query, type Tx } from "../db";
import type { ItineraryInput, ItineraryPlace, ItineraryStopInput } from "@/lib/itinerary-input";

export { ItineraryInput } from "@/lib/itinerary-input";

type ItineraryListItem = {
  id: number; title: string; days: number; stops: number; published: boolean; updated_at: string | null;
  cover_image: string | null; total_price: number | null; priced_stops: number;
};

const itineraryFields = "title, description, days, day_titles, cover_image, published, audience, duration_label, best_time, difficulty, notes";
const stopFields = [
  ["title", "text"], ["day_index", "int"], ["position", "int"], ["start_time", "text"], ["end_time", "text"],
  ["description", "text"], ["activity_id", "int"], ["activity_link_manual", "boolean"], ["duration_minutes", "int"],
  ["price_eur", "numeric"], ["price_note", "text"], ["opening_hours", "text"], ["tip", "text"], ["booking_required", "boolean"],
  ["travel_to_next", "text"], ["travel_mode", "text"], ["travel_minutes", "int"], ["address", "text"],
  ["latitude", "double precision"], ["longitude", "double precision"], ["image_url", "text"], ["link_url", "text"],
] as const;
const stopColumns = stopFields.map(([column]) => column).join(", ");
const stopOrder = "day_index, position NULLS LAST, start_time NULLS LAST, id";

export async function listItineraries(): Promise<ItineraryListItem[]> {
  return query(
    `SELECT i.id, i.title, i.days, i.published, i.updated_at::text, i.cover_image,
            stats.stops, stats.total_price, stats.priced_stops
       FROM itineraries i CROSS JOIN LATERAL (
         SELECT count(*)::int AS stops, sum(price_eur)::float8 AS total_price, count(price_eur)::int AS priced_stops
           FROM itinerary_activities WHERE itinerary_id = i.id
       ) stats ORDER BY i.updated_at DESC NULLS LAST, i.id DESC`,
  );
}

export async function itineraryPlaces() {
  return query<ItineraryPlace>(
    `SELECT a.id, a.name, a.category, a.kind, a.address, a.latitude, a.longitude, a.google_maps_url,
            a.opening_hours, a.published, pictures.photos[1] AS image, pictures.photos
       FROM activities a LEFT JOIN LATERAL (
         SELECT array_agg(image_url ORDER BY is_main DESC NULLS LAST, id) AS photos
           FROM activity_images WHERE activity_id = a.id AND NULLIF(image_url, '') IS NOT NULL
       ) pictures ON true ORDER BY a.name, a.id`,
  );
}

async function readItinerary(id: number, run: Tx["query"] = query) {
  const [itinerary] = await run<ItineraryInput & { id: number }>(
    `SELECT i.id, ${itineraryFields.split(", ").map((field) => `i.${field}`).join(", ")},
            COALESCE(s.stops, '[]'::jsonb) AS stops
       FROM itineraries i LEFT JOIN LATERAL (
         SELECT jsonb_agg(to_jsonb(stop) - 'id' ORDER BY ${stopOrder}) AS stops
         FROM (SELECT id, ${stopColumns} FROM itinerary_activities WHERE itinerary_id = i.id) stop
       ) s ON true WHERE i.id = $1`,
    [id],
  );
  return itinerary ?? null;
}

export async function getItinerary(id: number) {
  return readItinerary(id);
}

function readStops(tx: Tx, id: number) {
  return tx.query<ItineraryStopInput>(
    `SELECT ${stopColumns} FROM itinerary_activities WHERE itinerary_id = $1 ORDER BY ${stopOrder}`,
    [id],
  );
}

async function writeItinerary(tx: Tx, id: number | null, input: ItineraryInput, actor?: AdminSession) {
  const fields = [input.title, input.description, input.days, input.day_titles, input.cover_image, input.published,
    input.audience, input.duration_label, input.best_time, input.difficulty, input.notes];
  const assignments = itineraryFields.split(", ").map((name, index) => `${name} = $${index + 1}`).join(", ");
  const rows = id === null
    ? await tx.query<{ id: number }>(
      `INSERT INTO itineraries (${itineraryFields}) VALUES (${fields.map((_, index) => `$${index + 1}`).join(", ")}) RETURNING id`, fields,
    )
    : await tx.query<{ id: number }>(
      `UPDATE itineraries SET ${assignments}, updated_at = now() WHERE id = $12 RETURNING id`, [...fields, id],
    );
  if (!rows[0]) throw new Error("not_found");
  const itineraryId = rows[0].id;
  const previous = id !== null && actor ? await readStops(tx, id) : [];
  if (id !== null) await tx.query("DELETE FROM itinerary_activities WHERE itinerary_id = $1", [id]);
  if (input.stops.length) {
    const positions = new Map<number, number>();
    const stops = input.stops.map((stop) => {
      const index = positions.get(stop.day_index) ?? 0;
      positions.set(stop.day_index, index + 1);
      return { ...stop, position: stop.position ?? index };
    });
    const selections = stopFields.map(([name]) => name === "activity_id"
      ? "CASE WHEN stop.activity_link_manual THEN stop.activity_id ELSE matched.id END" : `stop.${name}`);
    await tx.query(
      `INSERT INTO itinerary_activities (itinerary_id, ${stopColumns})
       SELECT $1, ${selections.join(", ")}
         FROM jsonb_to_recordset($2::jsonb) AS stop(${stopFields.map(([name, type]) => `${name} ${type}`).join(", ")})
         LEFT JOIN LATERAL (
           SELECT min(a.id) AS id FROM activities a WHERE lower(a.name) = lower(stop.title)
           HAVING count(*) = 1
         ) matched ON NOT stop.activity_link_manual`,
      [itineraryId, JSON.stringify(stops)],
    );
  }
  if (actor) await auditCollection(tx, "itinerary", itineraryId, "stops", previous, await readStops(tx, itineraryId));
  return itineraryId;
}

export async function saveItinerary(id: number | null, input: ItineraryInput, actor?: AdminSession): Promise<number> {
  return auditedTransaction(actor, (tx) => writeItinerary(tx, id, input, actor));
}

export async function duplicateItinerary(id: number, actor: AdminSession) {
  return auditedTransaction(actor, async (tx) => {
    const source = await readItinerary(id, tx.query);
    if (!source) throw new Error("not_found");
    return writeItinerary(tx, null, {
      ...source, title: `${source.title.slice(0, 248)} (copia)`, published: false,
      stops: source.stops.map((stop) => ({ ...stop, activity_link_manual: true })),
    }, actor);
  });
}

export async function deleteItinerary(id: number, actor?: AdminSession): Promise<void> {
  await auditedTransaction(actor, (tx) => tx.query(`DELETE FROM itineraries WHERE id = $1`, [id]));
}
