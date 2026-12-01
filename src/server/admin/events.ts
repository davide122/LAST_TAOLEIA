import "server-only";
import { z } from "zod";
import { LANGUAGES } from "@/lib/i18n";
import { translateFields } from "../ai/translate";
import { query, queryOne } from "../db";
import type { StaffSession } from "../auth/guard";
import { auditedTransaction } from "./audit";
import { type EditorialTranslations, editorialTranslations, localDateTime, optionalEntity, optionalLocalDateTime, optionalText, shortText } from "./editorial-input";

const optionalUrl = z.union([z.literal("").transform(() => null), z.url({ protocol: /^https?$/ }).max(2048)]);
const optionalCoordinate = (min: number, max: number) =>
  z.union([z.literal("").transform(() => null), z.coerce.number().min(min).max(max)]);

export const EventInput = z.object({
  title: shortText,
  description: optionalText(12_000),
  category: z.string().trim().min(1, "Indica la categoria.").max(100),
  starts_at: localDateTime,
  ends_at: optionalLocalDateTime,
  venue_name: optionalText(200),
  activity_id: optionalEntity,
  address: optionalText(300),
  latitude: optionalCoordinate(-90, 90),
  longitude: optionalCoordinate(-180, 180),
  image_url: optionalUrl,
  ticket_url: optionalUrl,
  price_label: optionalText(100),
  sponsored: z.literal("on").optional().transform(Boolean),
}).refine(({ starts_at, ends_at }) => !ends_at || ends_at >= starts_at, {
  path: ["ends_at"], message: "La fine deve coincidere con l’inizio o essere successiva.",
}).refine(({ latitude, longitude }) => (latitude === null) === (longitude === null), {
  path: ["latitude"], message: "Indica entrambe le coordinate.",
});
type EventInput = z.infer<typeof EventInput>;

export function listAgenda() {
  return query<{
    id: number; title: string; category: string; starts_at: string; ends_at: string | null;
    venue_name: string | null; activity_name: string | null; published: boolean; sponsored: boolean;
    source_name: string | null;
    section: "today" | "week" | "later" | "past";
  }>(
    `WITH calendar AS (
       SELECT (now() AT TIME ZONE 'Europe/Rome')::date AS today,
              date_trunc('week', now() AT TIME ZONE 'Europe/Rome') + interval '1 week' AS next_week
     )
     SELECT e.id::int, e.title, e.category, e.starts_at::text, e.ends_at::text, e.venue_name,
            a.name AS activity_name, e.published, e.sponsored, e.source_name,
            CASE WHEN COALESCE(e.ends_at, e.starts_at) < today::timestamp AT TIME ZONE 'Europe/Rome' THEN 'past'
                 WHEN e.starts_at < (today + 1)::timestamp AT TIME ZONE 'Europe/Rome' THEN 'today'
                 WHEN e.starts_at < next_week AT TIME ZONE 'Europe/Rome' THEN 'week'
                 ELSE 'later' END AS section
       FROM taormina_events e CROSS JOIN calendar LEFT JOIN activities a ON a.id = e.activity_id
      ORDER BY e.starts_at, e.id`,
  );
}

export type EventRecord = {
  id: number; published: boolean; translations: EditorialTranslations;
  source_name: string | null; source_url: string | null;
} & EventInput;

export function getEvent(id: number) {
  return queryOne<EventRecord>(
    `SELECT id::int, title, description, category, venue_name, activity_id::int, address, latitude::float8, longitude::float8, image_url,
            ticket_url, price_label, published, sponsored, translations, source_name, source_url,
            to_char(starts_at AT TIME ZONE 'Europe/Rome', 'YYYY-MM-DD"T"HH24:MI') AS starts_at,
            to_char(ends_at AT TIME ZONE 'Europe/Rome', 'YYYY-MM-DD"T"HH24:MI') AS ends_at
       FROM taormina_events WHERE id = $1`, [id],
  );
}

export async function saveEvent(id: number | null, data: EventInput, actor: StaffSession) {
  return auditedTransaction(actor, async (tx) => {
    const values = [data.title, data.description, data.category, data.starts_at, data.ends_at, data.venue_name,
      data.activity_id, data.address, data.latitude, data.longitude, data.image_url, data.ticket_url, data.price_label, data.sponsored];
    const [row] = id === null ? await tx.query<{ id: number }>(
      `INSERT INTO taormina_events (title, description, category, starts_at, ends_at, venue_name, activity_id,
          address, latitude, longitude, image_url, ticket_url, price_label, sponsored, published, created_by)
        VALUES ($1, $2, $3, $4::timestamp AT TIME ZONE 'Europe/Rome', $5::timestamp AT TIME ZONE 'Europe/Rome',
                $6, $7, $8, $9, $10, $11, $12, $13, $14, false, $15) RETURNING id::int`,
      [...values, actor.userId],
    ) : await tx.query<{ id: number }>(
      `UPDATE taormina_events SET title = $1, description = $2, category = $3,
          starts_at = CASE WHEN to_char(starts_at AT TIME ZONE 'Europe/Rome', 'YYYY-MM-DD"T"HH24:MI') = $4
                           THEN starts_at ELSE $4::timestamp AT TIME ZONE 'Europe/Rome' END,
          ends_at = CASE WHEN to_char(ends_at AT TIME ZONE 'Europe/Rome', 'YYYY-MM-DD"T"HH24:MI') = $5
                         THEN ends_at ELSE $5::timestamp AT TIME ZONE 'Europe/Rome' END,
          venue_name = $6, activity_id = $7, address = $8, latitude = $9, longitude = $10, image_url = $11, ticket_url = $12,
          price_label = $13, sponsored = $14,
          translations = CASE WHEN title IS DISTINCT FROM $1 OR description IS DISTINCT FROM $2
                              THEN '{}'::jsonb ELSE translations END, updated_at = now()
        WHERE id = $15 RETURNING id::int`, [...values, id],
    );
    return row?.id;
  });
}

export async function setEventPublished(id: number, published: boolean, actor: StaffSession) {
  return auditedTransaction(actor, async (tx) => {
    const [row] = await tx.query(
      "UPDATE taormina_events SET published = $2, updated_at = now() WHERE id = $1 RETURNING id", [id, published],
    );
    return Boolean(row);
  });
}

export async function duplicateEvent(id: number, actor: StaffSession) {
  return auditedTransaction(actor, async (tx) => {
    const [row] = await tx.query<{ id: number }>(
      `INSERT INTO taormina_events (title, description, category, starts_at, ends_at, venue_name, activity_id,
          address, latitude, longitude, image_url, ticket_url, price_label, sponsored, published, translations, created_by)
        SELECT left(title, 192) || ' (copia)', description, category, starts_at, ends_at, venue_name, activity_id,
          address, latitude, longitude, image_url, ticket_url, price_label, sponsored, false, translations, $2
        FROM taormina_events WHERE id = $1 RETURNING id::int`, [id, actor.userId],
    );
    return row?.id;
  });
}

export async function deleteEvent(id: number, actor: StaffSession) {
  await auditedTransaction(actor, (tx) => tx.query("DELETE FROM taormina_events WHERE id = $1", [id]));
}

export async function translateEvent(id: number, actor: StaffSession) {
  const source = await queryOne<{ title: string; description: string | null }>(
    "SELECT title, description FROM taormina_events WHERE id = $1", [id],
  );
  if (!source) return false;
  const entries = await Promise.all(LANGUAGES.filter((lang) => lang !== "it").map(async (lang) =>
    [lang, await translateFields(source, lang, "an event in the Taormina agenda")] as const,
  ));
  const translations = editorialTranslations.parse(Object.fromEntries(entries));
  return auditedTransaction(actor, async (tx) => {
    const [row] = await tx.query(
      `UPDATE taormina_events SET translations = $2::jsonb, updated_at = now()
        WHERE id = $1 AND title = $3 AND description IS NOT DISTINCT FROM $4 RETURNING id`,
      [id, JSON.stringify(translations), source.title, source.description],
    );
    return Boolean(row);
  });
}
