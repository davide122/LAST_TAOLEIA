import { expect, it } from "vitest";
import { GET as checkDate, POST as requestBooking } from "@/app/api/bookings/route";
import { BOOKING_RESTRICTIONS } from "@/lib/i18n";
import { getActivityCardById } from "../activities/repository";
import { suggestPlaces } from "../activities/search";
import { applyPlaceKinds, previewPlaceKinds } from "../admin/classification";
import { OfferInput, PartnerOfferInput, saveOffer } from "../admin/offers";
import { listPendingReview, reviewChanges } from "../admin/review";
import { ClosureInput, listClosures, removeClosure, saveClosure } from "../availability/repository";
import { BookingFilters, BookingInput } from "../bookings/input";
import { createBooking, listPartnerBookings } from "../bookings/repository";
import { query, queryOne } from "../db";
import { dateInRome } from "../sponsorship/dates";
import { changePartnerOffer, createPartnerOffer, listPartnerOffers, redeemOffer } from "./offers";

const admin = { userId: 1, email: "admin@taoleia.test", role: "admin" } as const;

async function activity(name: string, category: string, attributes = {}) {
  const row = await queryOne<{ id: number }>(
    "INSERT INTO activities (name, email, category, attributes) VALUES ($1, 'venue@example.test', $2, $3) RETURNING id",
    [name, category, attributes],
  );
  return row!.id;
}

async function partner(activityId: number, slug: string) {
  const row = await queryOne<{ id: number }>(
    `INSERT INTO partner_users (activity_id, name, email, password_hash, must_change_password)
     VALUES ($1, $2, $3, 'test', false) RETURNING id`,
    [activityId, `Partner ${slug}`, `${slug}@example.test`],
  );
  return { userId: row!.id, activityId, version: 0, mustChangePassword: false };
}

const day = (offset: number) => dateInRome(new Date(Date.now() + offset * 86_400_000));

function booking(activityId: number, date: string, overrides: Record<string, unknown> = {}) {
  return BookingInput.parse({
    activityId, date, time: "20:30", visitorName: "Visitatore di prova", email: "visitor@example.test",
    partySize: 2, language: "fr", consent: true, ...overrides,
  });
}

it("blocks inclusive closures, full dates and weekly closing days across the booking and public flows", async () => {
  const category = "Trattorie per test disponibilità";
  const id = await activity("Trattoria chiusa", category, { reservable: true });
  const alternate = await activity("Trattoria disponibile", category, { reservable: true });
  const owner = await partner(id, "closures");
  const other = await partner(alternate, "closures-other");
  const range = ClosureInput.parse({ kind: "closed", starts_on: day(0), ends_on: day(2), reason: "Ferie" });

  expect(await saveClosure(other, id, range)).toBe(false);
  expect(await saveClosure(owner, id, range)).toBe(true);
  expect(await saveClosure(owner, id, range)).toBe(true);
  expect(await listClosures(id)).toHaveLength(1);
  expect(await saveClosure(admin, id, ClosureInput.parse({ kind: "full", starts_on: day(3) }))).toBe(true);
  const weeklyDate = day(5);
  const weekday = new Date(`${weeklyDate}T00:00:00Z`).getUTCDay() || 7;
  expect(await saveClosure(owner, id, ClosureInput.parse({ kind: "weekly", weekdays: [weekday] }))).toBe(true);

  for (const date of [day(0), day(2), weeklyDate]) {
    expect(await createBooking(booking(id, date))).toEqual({ status: "closed" });
  }
  expect(await createBooking(booking(id, day(3)))).toEqual({ status: "full" });
  expect(await createBooking(booking(alternate, day(0)))).toMatchObject({ status: "created" });
  expect(await createBooking(booking(id, day(4)))).toMatchObject({ status: "created" });
  expect((await getActivityCardById(id, "it"))?.availability).toEqual({ status: "closed", reason: "Ferie" });
  expect((await suggestPlaces(category, 3, "it")).map((option) => [option.id, option.availability.status]))
    .toEqual([[alternate, "open"], [id, "closed"]]);

  const response = await checkDate(new Request(`https://taoleia.test/api/bookings?activityId=${id}&date=${day(3)}`));
  expect(await response.json()).toEqual({ status: "full" });
  expect(response.headers.get("Cache-Control")).toBe("no-store");
  const rejected = await requestBooking(new Request("https://taoleia.test/api/bookings", {
    method: "POST",
    headers: { origin: "https://taoleia.test", host: "taoleia.test", "x-forwarded-for": "192.0.2.67" },
    body: JSON.stringify(booking(id, day(0))),
  }));
  expect(rejected.status).toBe(409);
  expect(await rejected.json()).toEqual({ error: "closed", message: BOOKING_RESTRICTIONS.fr.closed });

  const closure = (await listClosures(id)).find(({ kind }) => kind === "closed")!;
  expect(await removeClosure(other, alternate, closure.id)).toBe(false);
  expect(await removeClosure(owner, id, closure.id)).toBe(true);
  expect(await saveClosure(owner, id, ClosureInput.parse({ kind: "tonight" }))).toBe(true);
  expect((await getActivityCardById(id, "it"))?.availability).toEqual({ status: "full" });
  expect(await query(
    "SELECT action FROM admin_audit_log WHERE entity = 'closure' AND entity_id = $1 AND actor_partner_id = $2 ORDER BY id",
    [closure.id, owner.userId],
  )).toEqual([{ action: "create" }, { action: "delete" }]);
});

it("enforces each booking setting in Rome and keeps today’s filtered bookings at the top", async () => {
  const id = await activity("Prenotazioni con limiti", "Ristoranti", {
    reservable: true, booking_max_party_size: 4, booking_earliest_time: "18:00",
    booking_latest_time: "22:00", booking_notice_hours: 24,
  });
  const owner = await partner(id, "booking-settings");
  for (const [overrides, status] of [
    [{ partySize: 5 }, "partySize"],
    [{ time: "17:59" }, "bookingTime"],
    [{ time: "22:01" }, "bookingTime"],
  ] as const) {
    expect(await createBooking(booking(id, day(3), overrides))).toEqual({ status });
  }
  expect(await createBooking(booking(id, day(0)))).toEqual({ status: "notice" });
  const later = booking(id, day(3), { partySize: 4, time: "18:00" });
  expect(await createBooking(later)).toMatchObject({ status: "created" });
  await query("UPDATE activities SET attributes = attributes - 'booking_notice_hours' WHERE id = $1", [id]);
  expect(await createBooking(booking(id, day(0)))).toMatchObject({ status: "created" });
  expect((await listPartnerBookings(owner, BookingFilters.parse({ status: "pending" }))).map(({ booking_date }) => booking_date))
    .toEqual([day(0), day(3)]);
  await saveClosure(admin, id, ClosureInput.parse({ kind: "full", starts_on: day(3) }));
  expect(await createBooking(later)).toEqual({ status: "replay" });
});

it("queues partner offers for approval and enforces ownership, availability, remaining uses and ending", async () => {
  const id = await activity("Offerte partner", "Ristoranti");
  const owner = await partner(id, "offers");
  const other = await partner(2, "offers-other");
  const todayWeekday = new Date(`${day(0)}T00:00:00Z`).getUTCDay() || 7;
  const input = {
    title: "Calice per due", description: "Su richiesta", discount_label: "Calice omaggio", max_redemptions: "2",
    valid_from: "2020-01-01T10:00", valid_to: "2099-12-01T18:00", weekdays: [todayWeekday],
  };
  const parsed = PartnerOfferInput.parse(input);
  const offer = (await createPartnerOffer(owner, parsed))!;
  expect(await createPartnerOffer(owner, parsed)).toEqual(offer);
  expect(offer.code).toMatch(/^TAO-[2-9A-Z]{4}$/);
  expect(await createPartnerOffer(owner, PartnerOfferInput.parse({ ...input, code: offer.code.toLowerCase() }))).toBeNull();
  expect(await listPartnerOffers(owner)).toMatchObject([{ id: offer.id, review_status: "pending", remaining: 2 }]);
  expect(await listPartnerOffers(other)).toEqual([]);
  expect(await changePartnerOffer(other, offer.id, "pause")).toBe(false);
  expect(await redeemOffer(owner, offer.id, crypto.randomUUID())).toBe(false);
  expect((await getActivityCardById(id, "it"))?.exclusiveOffers).toBeUndefined();

  const pending = (await listPendingReview()).entries.find((entry) => entry.entity === "offer" && entry.entity_id === offer.id)!;
  expect(pending).toMatchObject({ activity_id: id, actor_name: "Partner offers", actor_partner_id: owner.userId });
  expect(await reviewChanges(admin, [pending.id], "approve")).toBe(1);
  expect((await getActivityCardById(id, "it"))?.exclusiveOffers).toMatchObject([
    { title: input.title, discountLabel: input.discount_label, code: offer.code, remaining: 2 },
  ]);

  const requestKey = crypto.randomUUID();
  expect(await redeemOffer(owner, offer.id, requestKey)).toBe(true);
  expect(await redeemOffer(owner, offer.id, requestKey)).toBe(true);
  expect((await getActivityCardById(id, "it"))?.exclusiveOffers?.[0]?.remaining).toBe(1);
  expect(await changePartnerOffer(owner, offer.id, "pause")).toBe(true);
  expect((await getActivityCardById(id, "it"))?.exclusiveOffers).toBeUndefined();
  expect(await changePartnerOffer(owner, offer.id, "resume")).toBe(true);
  expect(await changePartnerOffer(owner, offer.id, "end")).toBe(true);
  expect(await changePartnerOffer(owner, offer.id, "resume")).toBe(false);
  expect((await getActivityCardById(id, "it"))?.exclusiveOffers).toBeUndefined();

  const rejected = (await createPartnerOffer(owner, PartnerOfferInput.parse({ ...input, code: "RIFIUTO" })))!;
  const entry = (await listPendingReview()).entries.find((item) => item.entity === "offer" && item.entity_id === rejected.id)!;
  expect(await reviewChanges(admin, [entry.id], "undo")).toBe(1);
  expect(await listPartnerOffers(owner)).toEqual(expect.arrayContaining([expect.objectContaining({ id: rejected.id, review_status: "rejected" })]));
  expect(await changePartnerOffer(owner, rejected.id, "resume")).toBe(false);

  expect(await saveOffer(id, null, OfferInput.parse({ ...input, code: "STAFF", active: "on", translations: {} }), admin)).toBe(true);
  expect(await saveOffer(id, null, OfferInput.parse({
    ...input, code: "DOMANI", weekdays: [todayWeekday % 7 + 1], active: "on", translations: {},
  }), admin)).toBe(true);
  expect((await getActivityCardById(id, "it"))?.exclusiveOffers?.map(({ code }) => code)).toEqual(["STAFF"]);
});

it("previews deterministic category rules and applies the same snapshot in an audited batch", async () => {
  const cases = [
    ["Pizzeria", "restaurant"], ["Food", "restaurant"], ["Chiese", "church"], ["Musei", "museum"],
    ["Siti storici e archeologici", "monument"], ["Spiaggia", "beach"], ["Lido", "beach_club"],
    ["Casa vacanze", "hotel"], ["Tour ed escursioni", "tour"], ["Experience", "tour"],
    ["Itinerari | Top cinque | Ispirazione", "editorial"], ["Top cinque ristoranti", "editorial"], ["Itinerari, Parco naturale – Top 5", "park"],
    ["Categoria sconosciuta", null],
  ] as const;
  const ids = await Promise.all(cases.map(([category]) => activity(`Classificazione ${category}`, category)));
  const fallback = await activity("Albergo senza categoria riconoscibile", "Senza categoria");
  const existing = await activity("Già classificata", "Food");
  await query("UPDATE activities SET kind = 'shop' WHERE id = $1", [existing]);
  const stale = await previewPlaceKinds();
  await query("UPDATE activities SET category = 'Ristorante' WHERE id = $1", [ids[0]]);
  expect(await applyPlaceKinds(admin, stale.version)).toBeNull();
  const proposal = await previewPlaceKinds();
  expect(proposal.rows.filter((row) => ids.includes(row.id)).map(({ kind }) => kind)).toEqual(cases.map(([, kind]) => kind));
  expect(proposal.rows.some(({ id }) => id === existing)).toBe(false);
  expect(proposal.rows.find(({ id }) => id === fallback)?.kind).toBe("hotel");
  const count = proposal.rows.filter(({ kind }) => kind !== null).length;
  expect(await applyPlaceKinds(admin, proposal.version)).toBe(count);
  expect(await query("SELECT kind, published FROM activities WHERE id = ANY($1::int[]) ORDER BY id", [ids]))
    .toEqual(cases.map(([, kind]) => ({ kind, published: true })));
  expect(await query("SELECT changes->'kind' AS kind FROM admin_audit_log WHERE entity = 'activity' AND actor_id = 1 AND changes ? 'kind'"))
    .toHaveLength(count);
});
