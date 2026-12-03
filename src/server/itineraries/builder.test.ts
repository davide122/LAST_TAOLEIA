import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import { expect, it } from "vitest";
import { getPublicMap } from "../activities/repository";
import { getItinerary, itineraryPlaces, ItineraryInput, listItineraries, saveItinerary, duplicateItinerary } from "../admin/itineraries";
import { query } from "../db";
import { getPublishedItinerary, suggestItineraries } from "./public";

it("backfills existing stops by day, time and ID and can safely rerun the migration", async () => {
  const local = await PGlite.create();
  try {
    await local.exec(await readFile("test/fixtures/legacy-schema.sql", "utf8"));
    await local.exec(`
      INSERT INTO itineraries (title, days) VALUES ('Itinerario precedente', 2);
      INSERT INTO itinerary_activities (itinerary_id, title, day_index, start_time, end_time) VALUES
        (1, 'Seconda', 0, '10:00', '11:00'), (1, 'Prima', 0, '09:00', '10:00'),
        (1, 'Terza', 0, '10:00', '11:30'), (1, 'Quarta', 1, '10:00', '11:00');
    `);
    const sql = await readFile("db/migrations/013_itinerary_builder.sql", "utf8");
    await local.exec(sql);
    expect((await local.query(`SELECT title, position, price_eur, booking_required FROM itinerary_activities ORDER BY day_index, position`)).rows).toEqual([
      { title: "Prima", position: 0, price_eur: null, booking_required: false },
      { title: "Seconda", position: 1, price_eur: null, booking_required: false },
      { title: "Terza", position: 2, price_eur: null, booking_required: false },
      { title: "Quarta", position: 0, price_eur: null, booking_required: false },
    ]);
    await local.exec("UPDATE itinerary_activities SET position = 8, start_time = NULL, end_time = NULL WHERE title = 'Terza'");
    await local.exec(sql);
    expect((await local.query("SELECT position, start_time, end_time FROM itinerary_activities WHERE title = 'Terza'")).rows)
      .toEqual([{ position: 8, start_time: null, end_time: null }]);
    await expect(local.exec("UPDATE itinerary_activities SET latitude = 37.9 WHERE title = 'Terza'")).rejects.toThrow("itinerary_stop_coordinate_pair");
  } finally {
    await local.close();
  }
});

it("saves, duplicates and publishes a five-stop itinerary with a route and hides unpublished linked activities", async () => {
  const actor = { userId: 1, email: "itinerari@example.test", version: 1 };
  const draft = ItineraryInput.parse({
    title: "Taormina in un giorno", days: 1, day_titles: ["Dal teatro al mare"], best_time: "Da aprile a ottobre",
    difficulty: "moderate", notes: "Porta acqua e scarpe comode.", cover_image: "https://example.com/taormina.jpg",
    audience: "coppie", duration_label: "Una giornata", published: true,
    stops: [
      { title: "Tramonto", day_index: 0, position: 4, start_time: "18:30", price_eur: 0, activity_link_manual: true, latitude: 37.851, longitude: 15.285 },
      { title: "Teatro Antico di Taormina", day_index: 0, position: 0, start_time: "09:30", end_time: "10:30", price_eur: 14.5, tip: "Sali fino all’ultima gradinata.", booking_required: true },
      { title: "Pranzo libero", day_index: 0, position: 2, duration_minutes: 60, activity_link_manual: true },
      { title: "Isola Bella in funivia", day_index: 0, position: 3, price_eur: 6, price_note: "A tratta", opening_hours: "09:00–19:00",
        activity_link_manual: true, latitude: 37.85, longitude: 15.3, address: "Via Nazionale", image_url: "https://example.com/mare.jpg", link_url: "https://example.com/funivia" },
      { title: "Passeggiata sul Corso Umberto", day_index: 0, position: 1, price_eur: 0, latitude: 37.852, longitude: 15.287,
        activity_link_manual: true, travel_mode: "walk", travel_minutes: 7, travel_to_next: "Via San Giuseppe" },
    ],
  });
  const [{ id: hidden }] = await query<{ id: number }>("INSERT INTO activities (name, email, published, latitude, longitude) VALUES ('Ingresso riservato', '', false, 37.86, 15.29) RETURNING id");
  const input = {
    ...draft, stops: [...draft.stops, { ...draft.stops[0], position: 5, title: "Ingresso riservato", price_eur: 100, activity_id: hidden }],
  };
  const id = await saveItinerary(null, input, actor);
  const loaded = await getItinerary(id);
  expect(loaded).toMatchObject({ day_titles: draft.day_titles, difficulty: draft.difficulty, best_time: draft.best_time });
  expect(loaded?.stops.map(({ position, title }) => [position, title])).toEqual([
    [0, "Teatro Antico di Taormina"], [1, "Passeggiata sul Corso Umberto"], [2, "Pranzo libero"],
    [3, "Isola Bella in funivia"], [4, "Tramonto"], [5, "Ingresso riservato"],
  ]);
  expect(loaded?.stops[0]).toMatchObject({ activity_id: 1, price_eur: 14.5 });
  expect(loaded?.stops[1]).toMatchObject({ start_time: null, end_time: null, travel_mode: "walk", travel_minutes: 7, price_eur: 0 });
  expect(loaded?.stops[3]).toMatchObject({ link_url: "https://example.com/funivia", longitude: 15.3 });
  expect((await itineraryPlaces()).find((p) => p.id === 1)).toMatchObject({ image: "https://example.com/teatro.jpg", published: true });
  expect((await listItineraries()).find((row) => row.id === id)).toMatchObject({ stops: 6, priced_stops: 5, total_price: 120.5 });

  const published = await getPublishedItinerary(id, "en");
  expect(published).toMatchObject({ id, totalPrice: 20.5, bestTime: "Da aprile a ottobre", cover: draft.cover_image, dayTitles: draft.day_titles });
  expect(published?.stops).toMatchObject([
    { title: "Ancient Theatre of Taormina", activityId: 1, image: "https://example.com/teatro.jpg", price: 14.5, bookingRequired: true },
    { title: "Passeggiata sul Corso Umberto", lat: 37.852, price: 0, travel: { mode: "walk", minutes: 7, text: "Via San Giuseppe" } },
    { title: "Pranzo libero", start: null, end: null, duration: 60, price: null },
    { title: "Isola Bella in funivia", lat: 37.85, lng: 15.3, address: "Via Nazionale", link: "https://example.com/funivia" },
    { title: "Tramonto", price: 0 },
  ]);
  expect((await suggestItineraries("un giorno coppie", "en"))[0]).toEqual(published);
  expect((await getPublicMap("en")).routes.find((route) => route.id === id)?.stops).toMatchObject([
    { name: "Ancient Theatre of Taormina", number: 1, activityId: 1 },
    { name: "Passeggiata sul Corso Umberto", number: 2, lat: 37.852, lng: 15.287 },
    { name: "Isola Bella in funivia", number: 4, lat: 37.85, lng: 15.3 },
    { name: "Tramonto", number: 5 },
  ]);

  const copy = await duplicateItinerary(id, actor);
  expect(await getPublishedItinerary(copy, "it")).toBeNull();
  expect(await getItinerary(copy)).toMatchObject({
    title: "Taormina in un giorno (copia)", published: false, stops: loaded?.stops.map((stop) => ({ ...stop, activity_link_manual: true })),
  });
  expect(await query("SELECT entity_id FROM admin_audit_log WHERE entity_id IN ($1, $2) AND entity = 'itinerary' AND changes ? 'stops'", [id, copy]))
    .toHaveLength(2);
});

it("loads older rows without rich fields and keeps title-based linking when resaving them", async () => {
  const [{ id }] = await query<{ id: number }>("INSERT INTO itineraries (title, days) VALUES ('Itinerario storico', 1) RETURNING id");
  await query(`INSERT INTO itinerary_activities (itinerary_id, title, day_index, start_time, end_time)
    VALUES ($1, 'Isola Bella', 0, '11:00', '12:00'), ($1, 'Teatro Antico di Taormina', 0, '09:00', '10:00')`, [id]);
  const loaded = (await getItinerary(id))!;
  expect(loaded.stops).toMatchObject([
    { title: "Teatro Antico di Taormina", position: null, price_eur: null, booking_required: false },
    { title: "Isola Bella", position: null, activity_id: null },
  ]);
  await saveItinerary(id, loaded);
  expect((await getItinerary(id))?.stops).toMatchObject([{ activity_id: 1, position: 0 }, { activity_id: 2, position: 1 }]);
});
