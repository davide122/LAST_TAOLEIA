import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeAll, expect, it, vi } from "vitest";
import { createActivityFromLeadAction } from "@/app/(site)/admin/(panel)/activities/actions";
import NewActivityPage from "@/app/(site)/admin/(panel)/activities/new/page";
import { deleteOfferAction } from "@/app/(site)/admin/(panel)/activities/offer-actions";
import { deleteEventAction } from "@/app/(site)/admin/(panel)/events/actions";
import { updateLeadAction } from "@/app/(site)/admin/(panel)/leads/actions";
import LeadsPage from "@/app/(site)/admin/(panel)/leads/page";
import { GET as monthlyReports } from "@/app/api/cron/partner-reports/route";
import { dateInRome } from "../sponsorship/dates";
import { query, queryOne } from "../db";
import { createSessionToken, type PartnerSession } from "../auth/session";
import type { StaffSession } from "../auth/guard";
import { listUpcomingEvents } from "../events/public";
import { saveLead } from "../leads";
import { activeOffersFor } from "../offers/public";
import { listPartnerOffers, redeemOffer } from "../partner/offers";
import { previousMonthForRun } from "../partner/monthly-reports";
import { qrDrawing, sourceUrl } from "../qr/svg";
import { duplicateEvent, EventInput, getEvent, listAgenda, saveEvent, setEventPublished, translateEvent } from "./events";
import { ActivityInput, saveActivity } from "./activities";
import { countNewLeads, LeadFilters, listAdminLeads, wonLeadPrefill } from "./leads";
import { deleteOffer, OfferInput, saveOffer } from "./offers";
import { canUndo, listPendingReview, reviewChanges } from "./review";
import { createSource, listSourceStats, SourceInput } from "./sources";

const mocks = vi.hoisted(() => ({ token: "", sendMail: vi.fn() }));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => ({ value: mocks.token }) }) }));
vi.mock("next/navigation", () => ({ redirect: (href: string) => { throw new Error(href); }, useRouter: () => ({ push: vi.fn() }) }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn(), refresh: vi.fn() }));
vi.mock("nodemailer", () => ({ default: { createTransport: () => ({ sendMail: mocks.sendMail }) } }));

let admin: StaffSession;
let editor: StaffSession;
let adminToken: string;
let editorToken: string;
const emptyPageProps = { params: Promise.resolve({}), searchParams: Promise.resolve({}) };

beforeAll(async () => {
  const id = (await queryOne<{ id: number }>(
    "INSERT INTO users (name, email, password, role) VALUES ($1, $2, $3, $4) RETURNING id",
    ["Staff agenda", "editor-agenda@example.test", "unused", "editor"],
  ))!.id;
  admin = { userId: 1, role: "admin", email: "owner@example.test" };
  editor = { userId: id, role: "editor", email: "editor-agenda@example.test" };
  process.env.AUTH_SECRET = "test-agenda-secret-at-least-32-characters";
  [adminToken, editorToken] = await Promise.all([createSessionToken(admin), createSessionToken(editor)]);
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

it("extends an existing empty events table in place and applies the migration twice", async () => {
  const db = await PGlite.create();
  try {
    await db.exec(`
      CREATE TABLE users (id INTEGER PRIMARY KEY);
      CREATE TABLE activities (id INTEGER PRIMARY KEY);
      CREATE TABLE conversations (id INTEGER PRIMARY KEY);
      CREATE TABLE partner_users (id INTEGER PRIMARY KEY);
      CREATE TABLE partner_leads (id INTEGER PRIMARY KEY);
      CREATE TABLE bookings (activity_id INTEGER, created_at TIMESTAMPTZ);
      CREATE TABLE taormina_events (id BIGSERIAL PRIMARY KEY, title TEXT NOT NULL);
      CREATE FUNCTION record_admin_change() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RETURN NULL; END $$;
    `);
    const identity = await db.query("SELECT 'taormina_events'::regclass::oid");
    const sql = await readFile(new URL("../../../db/migrations/007_partner_agenda.sql", import.meta.url), "utf8");
    await db.exec(sql);
    await db.exec(sql);
    expect((await db.query("SELECT 'taormina_events'::regclass::oid")).rows).toEqual(identity.rows);
    expect((await db.query("SELECT title, category, starts_at, translations FROM taormina_events")).rows).toEqual([]);
    const event = await db.query(
      `INSERT INTO taormina_events (title, category, starts_at) VALUES ('In prova', 'Musica', now())
        RETURNING published, sponsored, translations`,
    );
    expect(event.rows).toEqual([{ published: false, sponsored: false, translations: {} }]);
    expect((await db.query(`SELECT data_type FROM information_schema.columns
      WHERE table_name = 'conversations' AND column_name = 'source'`)).rows).toEqual([{ data_type: "text" }]);
  } finally {
    await db.close();
  }
});

it("protects leads, filters by status and prefills a commercial form only for won leads", async () => {
  const id = await saveLead({
    businessName: "Terme del Sole", businessType: "wellness", contactName: "Contatto Test",
    email: "terme@example.test", phone: null, message: "Vorrei entrare in guida", consent: true,
  });
  const leadPage = { ...emptyPageProps, searchParams: Promise.resolve({ lead: String(id) }) };
  expect(await countNewLeads()).toBe(1);
  expect(await wonLeadPrefill(id)).toBeUndefined();
  mocks.token = editorToken;
  await expect(LeadsPage(emptyPageProps)).rejects.toThrow("/admin");
  await expect(updateLeadAction(id, { status: "won" })).rejects.toThrow("Permessi insufficienti");
  await expect(createActivityFromLeadAction({}, new FormData())).rejects.toThrow("Permessi insufficienti");
  mocks.token = adminToken;
  expect(await updateLeadAction(id, { status: "contacted", notes: "Richiamare lunedì" })).toMatchObject({ ok: true });
  expect(await countNewLeads()).toBe(0);
  expect(await listAdminLeads(LeadFilters.parse({ status: "contacted", q: "terme" })))
    .toMatchObject([{ id, notes: "Richiamare lunedì" }]);
  await expect(updateLeadAction(id, { status: "won" })).rejects.toThrow(`/admin/leads?status=won&acquisita=${id}`);
  expect(await listAdminLeads(LeadFilters.parse({ status: "new" }))).toEqual([]);
  expect(await wonLeadPrefill(id)).toEqual({ name: "Terme del Sole", kind: "wellness" });
  expect(renderToStaticMarkup(await NewActivityPage(leadPage))).toContain("Pagamento per l’inserimento in guida");
  const form = new FormData();
  form.set("payload", JSON.stringify({ name: "Terme del Sole", kind: "wellness", images: [] }));
  expect(await createActivityFromLeadAction({}, form)).toMatchObject({ ok: false, message: expect.stringContaining("pagamento") });
  expect(renderToStaticMarkup(await LeadsPage(emptyPageProps))).toContain(`lead=${id}`);
  const wonPage = await LeadsPage({ ...emptyPageProps, searchParams: Promise.resolve({ status: "won", acquisita: String(id) }) });
  expect(renderToStaticMarkup(wonPage)).toContain("Terme del Sole · Richiesta acquisita");
  const today = dateInRome();
  for (const [field, value] of Object.entries({
    amount: "250", plan: "Base", paid_at: today, period_start: today, period_end: today,
  })) form.set(field, value);
  await expect(createActivityFromLeadAction({}, form)).rejects.toThrow(/^\/admin\/activities\/\d+\?created=1$/);
  expect(await query(
    `SELECT p.amount_cents FROM verified_activity_payments p JOIN activities a ON a.id = p.activity_id
      WHERE a.name = $1 AND a.kind = $2`, ["Terme del Sole", "wellness"],
  )).toEqual([{ amount_cents: 25_000 }]);
  expect(await updateLeadAction(id, { status: "lost" })).toMatchObject({ ok: true });
  expect(await wonLeadPrefill(id)).toBeUndefined();
});

function eventInput(title: string, start: string, sponsored = false) {
  return EventInput.parse({
    title, description: "Descrizione", category: "Musica", starts_at: start, ends_at: "", venue_name: "",
    activity_id: "1", address: "", latitude: "", longitude: "", image_url: "", ticket_url: "", price_label: "",
    sponsored: sponsored ? "on" : undefined,
  });
}

it("lists published events chronologically with sponsorship for ties and localizes the requested text", async () => {
  const earlier = (await saveEvent(null, eventInput("Concerto prima", "2040-06-05T18:00"), admin))!;
  const regular = (await saveEvent(null, eventInput("Concerto ordinario", "2040-06-05T19:00"), admin))!;
  const sponsored = (await saveEvent(null, eventInput("Concerto partner", "2040-06-05T19:00", true), editor))!;
  const later = (await saveEvent(null, eventInput("Concerto dopo", "2040-06-05T20:00", true), admin))!;
  const copy = (await duplicateEvent(sponsored, editor))!;
  for (const id of [earlier, regular, sponsored, later]) await setEventPublished(id, true, admin);
  expect(await getEvent(copy)).toMatchObject({ title: "Concerto partner (copia)", published: false });
  await saveEvent(copy, { ...eventInput("Agenda modificata", "2040-06-05T19:30"), activity_id: null }, editor);
  const updated = (await listPendingReview()).entries.find((entry) => entry.entity === "event" && entry.entity_id === copy && entry.action === "update")!;
  expect(canUndo(updated)).toBe(true);
  await reviewChanges(admin, [updated.id], "undo");
  expect(await getEvent(copy)).toMatchObject({ title: "Concerto partner (copia)", activity_id: 1 });

  vi.stubEnv("OPENAI_BASE_URL", "https://openai.test/v1");
  vi.stubEnv("OPENAI_API_KEY", "test-key");
  const translation = vi.fn(async () => Response.json({
    output: [{ type: "message", content: [{ type: "output_text", text: JSON.stringify({ title: "Translated concert", description: "" }) }] }],
  }));
  vi.stubGlobal("fetch", translation);
  expect(await translateEvent(sponsored, editor)).toBe(true);
  expect(translation).toHaveBeenCalledTimes(4);
  const window = { lang: "en", from: "2040-06-05T16:00:00Z", to: "2040-06-05T19:00:00Z", category: "musica", limit: 3 } as const;
  const rows = await listUpcomingEvents(window);
  expect(rows.map((row) => row.id)).toEqual([earlier, sponsored, regular]);
  expect(rows[1]).toMatchObject({ title: "Translated concert", description: "Descrizione", activity_id: 1, starts_at: "2040-06-05T17:00:00.000Z" });
  expect(await listUpcomingEvents({ ...window, category: "Teatro" })).toEqual([]);
  expect(await listUpcomingEvents({ ...window, from: window.to })).toEqual([]);
  expect((await listAgenda()).find((event) => event.id === earlier)?.section).toBe("later");
  mocks.token = editorToken;
  await expect(deleteEventAction(sponsored)).rejects.toThrow("Permessi insufficienti");
  await setEventPublished(sponsored, false, editor);
  expect((await listUpcomingEvents(window)).map((row) => row.id)).toEqual([earlier, regular, later]);
});

async function partner(activityId: number, tag: string, disabled = false) {
  const user = await queryOne<{ id: number }>(
    `INSERT INTO partner_users (activity_id, name, email, password_hash, disabled)
      VALUES ($1, $2, $3, $4, $5) RETURNING id`,
    [activityId, tag, `${tag}@example.test`, "unused", disabled],
  );
  return { userId: user!.id, activityId, mustChangePassword: false, version: 0 } satisfies PartnerSession;
}

it("localizes available offers and records only owned redemptions within the limit under retry", async () => {
  const input = OfferInput.parse({
    title: "Due per uno", description: "", code: "SOLE", valid_from: "2020-01-01T10:00", valid_to: "2099-12-01T18:00",
    max_redemptions: "2", active: "on", translations: { en: { title: "Two for one", description: "A special offer" } },
  });
  expect(await saveOffer(1, null, input, editor)).toBe(true);
  const id = (await queryOne<{ id: number }>("SELECT id FROM activity_offers WHERE code = $1", [input.code]))!.id;
  const owner = await partner(1, "offer-owner");
  const other = await partner(2, "offer-other");
  const active = await activeOffersFor(1, "en");
  expect(active).toEqual([{ title: "Two for one", description: "A special offer", code: "SOLE", valid_to: "2099-12-01T17:00:00.000Z", discount_label: null, remaining: 2 }]);
  expect(await listPartnerOffers(other)).toEqual([]);
  expect(await redeemOffer(other, id, randomUUID())).toBe(false);

  const first = randomUUID();
  expect(await Promise.all([redeemOffer(owner, id, first), redeemOffer(owner, id, first)])).toEqual([true, true]);
  expect(await listPartnerOffers(owner)).toMatchObject([{ id, redemptions: 1, redeemable: true }]);
  const attempts = await Promise.all([redeemOffer(owner, id, randomUUID()), redeemOffer(owner, id, randomUUID())]);
  expect(attempts.sort()).toEqual([false, true]);
  expect(await activeOffersFor(1, "en")).toEqual([]);
  expect(await listPartnerOffers(owner)).toMatchObject([{ redemptions: 2, redeemable: false }]);
  expect(await query("SELECT id FROM offer_redemptions WHERE offer_id = $1", [id])).toHaveLength(2);
  mocks.token = editorToken;
  await expect(deleteOfferAction(1, id)).rejects.toThrow("Permessi insufficienti");
  const audit = (await listPendingReview()).entries.find((entry) => entry.entity === "offer" && entry.entity_id === id)!;
  await expect(reviewChanges(admin, [audit.id], "undo")).rejects.toThrow("già utilizzato");
  await deleteOffer(1, id, admin);
  expect(await query("SELECT id FROM offer_redemptions WHERE offer_id IS NULL AND activity_id = $1", [1])).toHaveLength(2);
});

it("reports separate 30-day counts by QR source and audits editor changes", async () => {
  const source = SourceInput.parse({ name: "Albergo Stella", slug: "albergo-stella", kind: "hotel", activity_id: "", notes: "" });
  const id = (await createSource(source, editor))!;
  expect(await createSource(source, admin)).toBeUndefined();
  expect(SourceInput.safeParse({ ...source, slug: "?src=x" }).success).toBe(false);
  const [recent, old] = await query<{ id: number }>(
    `INSERT INTO conversations (thread_id, language, source, start_time)
      VALUES ($1, 'it', $3, now() - interval '1 day'), ($2, 'it', $3, now() - interval '40 days') RETURNING id`,
    ["qr-recent", "qr-old", source.slug],
  );
  await query(
    `INSERT INTO conversation_messages (conversation_id, role, content, metadata, timestamp)
      VALUES ($1, 'user', 'domanda', NULL, now()),
             ($1, 'assistant', 'risposta', '{"cards":[{"id":1},{"id":2}]}'::jsonb, now()),
             ($2, 'user', 'domanda recente', NULL, now()),
             ($2, 'assistant', 'risposta vecchia', '{"cards":[{"id":1}]}'::jsonb, now() - interval '31 days'),
             ($2, 'assistant', 'metadati irregolari', '{"cards":{}}'::jsonb, now())`,
    [recent.id, old.id],
  );
  expect((await listSourceStats()).find((row) => row.id === id)).toMatchObject({ conversations: 1, questions: 2, cards: 2 });
  vi.stubEnv("NEXT_PUBLIC_BASE_URL", "https://taoleia.example.test");
  expect(sourceUrl(source.slug)).toBe("https://taoleia.example.test/?src=albergo-stella");
  const kiosk = sourceUrl(source.slug, true);
  expect(kiosk).toBe("https://taoleia.example.test/totem?src=albergo-stella");
  expect(qrDrawing(kiosk)).toMatchObject({ size: expect.any(Number), path: expect.stringMatching(/^M4 4h1v1h-1z/) });
  expect(qrDrawing(kiosk)).not.toEqual(qrDrawing(sourceUrl(source.slug)));
  const audit = (await listPendingReview()).entries.find((entry) => entry.entity === "source" && entry.entity_id === id)!;
  expect(audit).toMatchObject({ subject_name: "Albergo Stella", actor_role: "editor" });
  await expect(reviewChanges(admin, [audit.id], "undo")).rejects.toThrow("già utilizzato");
  await expect(reviewChanges(admin, [audit.id], "approve")).resolves.toBe(1);
});

it("sends a single private report per eligible account for the previous Rome calendar month", async () => {
  const now = new Date("2025-03-31T22:30:00Z");
  expect(dateInRome(now)).toBe("2025-04-01");
  expect(previousMonthForRun(now)).toEqual({ from: "2025-03-01", to: "2025-03-31" });
  const eligible = await partner(3, "monthly-eligible");
  await partner(3, "monthly-disabled", true);
  await partner(4, "monthly-expired");
  await query(
    `INSERT INTO activity_payments (activity_id, amount_cents, paid_at, period_start, period_end, plan, created_by)
      VALUES (3, 20000, '2025-03-01', '2025-03-01', '2025-04-30', 'Base', $1),
             (4, 20000, '2025-03-01', '2025-03-01', '2025-04-30', 'Base', $2)`,
    [admin.userId, editor.userId],
  );
  const thread = await queryOne<{ id: number }>(
    "INSERT INTO conversations (thread_id, language) VALUES ($1, 'it') RETURNING id", ["monthly-report"],
  );
  await query(
    `INSERT INTO conversation_messages (conversation_id, role, content, metadata, timestamp)
      VALUES ($1, 'user', $2, NULL, '2025-03-31T21:59:00Z'),
             ($1, 'assistant', 'schede', '{"cards":[{"id":"3"},{"id":3}]}'::jsonb, '2025-03-31T21:59:59Z'),
             ($1, 'assistant', 'fuori periodo', '{"cards":[{"id":3}]}'::jsonb, '2025-03-31T22:00:00Z')`,
    [thread!.id, "Quanto costa, contatta Rosalinda a persona@example.test +39 345 1234567"],
  );
  await query(
    `INSERT INTO bookings (activity_id, visitor_name, visitor_email, booking_date, booking_time, party_size, language, created_at, consent_at)
      VALUES (3, 'Visitatore', 'visitor@example.test', '2025-04-02', '19:00', 2, 'it', '2025-03-25T18:00:00Z', now())`,
  );
  await query(
    "INSERT INTO offer_redemptions (activity_id, request_key, redeemed_at) VALUES (3, $1, '2025-03-20T08:00:00Z')", [randomUUID()],
  );
  vi.setSystemTime(now);
  vi.stubEnv("CRON_SECRET", "test-cron-secret-32-characters");
  vi.stubEnv("SMTP_USER", "smtp@example.test");
  vi.stubEnv("SMTP_PASS", "fake-only");
  vi.stubEnv("NEXT_PUBLIC_BASE_URL", "https://taoleia.example.test");
  mocks.sendMail.mockReset().mockResolvedValue({ accepted: ["monthly-eligible@example.test"] });
  const run = (bearer = "Bearer test-cron-secret-32-characters") =>
    monthlyReports(new Request("https://taoleia.example.test/api/cron/partner-reports", { headers: { authorization: bearer } }));
  expect((await run("Bearer incorrect")).status).toBe(401);
  expect((await run("bearer test-cron-secret-32-characters")).status).toBe(401);
  const outcomes = await Promise.all([run(), run()]);
  expect(outcomes.map((response) => response.status)).toEqual([200, 200]);
  expect(mocks.sendMail).toHaveBeenCalledTimes(1);
  const mail = mocks.sendMail.mock.calls[0][0];
  expect(mail).toMatchObject({ to: "monthly-eligible@example.test", subject: "Taoleia · Riepilogo di marzo 2025" });
  for (const text of ["Aperture della scheda in chat · 2", "Posizione per aperture", "Utilizzi delle offerte registrati · 1",
    "Richieste di prenotazione ricevute · 1", "quanto costa", "https://taoleia.example.test/partner"]) expect(mail.text).toContain(text);
  for (const privateText of ["Rosalinda", "persona@", "1234567", "visitor@"]) expect(mail.text).not.toContain(privateText);
  expect(await query("SELECT partner_user_id FROM partner_report_sends WHERE report_month = $1 AND sent_at IS NOT NULL", ["2025-03-01"]))
    .toEqual([{ partner_user_id: eligible.userId }]);
  vi.setSystemTime(new Date("2025-04-02T10:00:00Z"));
  expect(await (await run()).json()).toEqual({ skipped: "outside_schedule" });
});

it("retries explicit SMTP rejections and keeps the claim when delivery is uncertain", async () => {
  const cutoff = new Date("2000-06-01T10:00:00Z");
  vi.setSystemTime(cutoff);
  vi.stubEnv("CRON_SECRET", "test-cron-secret-32-characters");
  vi.stubEnv("SMTP_USER", "smtp@example.test");
  vi.stubEnv("SMTP_PASS", "fake-only");
  const activityId = await saveActivity(null, ActivityInput.parse({ name: "Museo per test SMTP", kind: "museum", images: [] }));
  const retryable = await partner(activityId, "monthly-retry");
  const uncertain = await partner(activityId, "monthly-uncertain");
  await query(
    `INSERT INTO activity_payments (activity_id, amount_cents, paid_at, period_start, period_end, plan, created_by)
      VALUES ($1, 20000, '2000-05-01', '2000-05-01', '2000-06-30', 'Base', $2)`,
    [activityId, admin.userId],
  );
  mocks.sendMail.mockReset().mockImplementation(async ({ to }) => {
    if (to === "monthly-retry@example.test") throw Object.assign(new Error("Mailbox temporarily unavailable"), { responseCode: 450 });
    throw new Error("Connection lost after DATA");
  });
  const request = new Request("https://taoleia.example.test/api/cron/partner-reports", {
    headers: { authorization: "Bearer test-cron-secret-32-characters" },
  });
  const first = await monthlyReports(request);
  expect(first.status).toBe(503);
  expect(await first.json()).toMatchObject({ sent: 0, failed: 1, uncertain: 1 });
  expect(await query("SELECT partner_user_id FROM partner_report_sends WHERE partner_user_id = ANY($1::int[]) AND sent_at IS NULL",
    [[retryable.userId, uncertain.userId]])).toEqual([{ partner_user_id: uncertain.userId }]);

  mocks.sendMail.mockReset().mockResolvedValue({ accepted: ["monthly-retry@example.test"] });
  expect((await monthlyReports(request)).status).toBe(200);
  expect(mocks.sendMail).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ to: "monthly-retry@example.test" }));
});
