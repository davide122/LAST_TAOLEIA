import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { createSessionToken } from "../auth/session";
import { query, queryOne } from "../db";
import { getActivityReport, listPartners, presetPeriod } from "./reports";
import { getActivitySponsorship, getSponsorshipOverview } from "./sponsorship";
import { activityAuthorship, activityHistory, listPendingReview, countPendingReview } from "./review";
import { dateInRome, annualCoverageEnd } from "../sponsorship/dates";
import { ActivityInput, getActivity, listActivities, saveActivity } from "./activities";
import { getSponsorshipWeights } from "../sponsorship/repository";
import { searchActivity, suggestPlaces } from "../activities/search";
import { getActivityCardById } from "../activities/repository";
import { runAgentTurn } from "../agent/run";
import { GET as getMap } from "@/app/api/activities/map/route";
import { GET as getReviewCount } from "@/app/api/admin/review/count/route";
import { GET as getPartnersCsv } from "@/app/api/admin/partners/export/route";
import { addPaymentAction, duplicateActivityAction, saveActivityAction, saveTranslationAction, setActivityPublishedAction } from "@/app/(site)/admin/(panel)/activities/actions";
import { bulkApproveAction, publishArchivedDraftAction, restoreActivityTextAction, reviewEntryAction, verifyPaymentAction } from "@/app/(site)/admin/(panel)/review/actions";
import OverviewPage from "@/app/(site)/admin/(panel)/page";
import EditActivityPage from "@/app/(site)/admin/(panel)/activities/[id]/page";
import NewActivityPage from "@/app/(site)/admin/(panel)/activities/new/page";
import PartnersPage from "@/app/(site)/admin/(panel)/partners/page";
import ReviewPage from "@/app/(site)/admin/(panel)/review/page";

const auth = vi.hoisted(() => ({ value: "" }));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => ({ value: auth.value }) }) }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn() }),
  redirect: (href: string) => { throw new Error(href); },
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn(), refresh: vi.fn() }));

const today = dateInRome();
type FormInput = {
  name: string;
  category: string;
  description: string;
  opening_hours: string;
  kind: string | null;
  google_maps_url: string;
  images: { url: string; description: string; is_main: boolean }[];
};

const formInput: FormInput = {
  name: "Giardino Eliotropio",
  category: "Giardini Eliotropio",
  description: "Testo iniziale. ".repeat(600).trim(),
  opening_hours: "Sempre aperto",
  kind: "viewpoint",
  google_maps_url: "https://www.google.com/maps/place/Giardino/@37.85,15.28,17z",
  images: [{ url: "https://example.test/giardino.jpg", description: "Il giardino con vista sul mare", is_main: true }],
};
const payment = {
  amount: "925,50", paid_at: today, period_start: today,
  period_end: annualCoverageEnd(today), plan: "Base", notes: "Bonifico ricevuto",
};

function form(input: FormInput, fields: Record<string, string> = {}) {
  const data = new FormData();
  data.set("payload", JSON.stringify(input));
  for (const [field, value] of Object.entries(fields)) data.set(field, value);
  return data;
}

async function newActivity(input: FormInput, fields?: Record<string, string>) {
  await expect(saveActivityAction(null, {}, form(input, fields))).rejects.toThrow(/^\/admin\/activities\/\d+\?created=1$/);
  return (await queryOne<{ id: number }>("SELECT id FROM activities WHERE name = $1", [input.name]))!.id;
}

async function runCardTool(name: string) {
  const callbacks = { onResponseId: vi.fn(), onText: vi.fn(), onCard: vi.fn() };
  const fetch = vi.spyOn(globalThis, "fetch").mockImplementation(async (_url, init) => {
    const body = JSON.parse(String(init?.body));
    const output = body.previous_response_id ? [{ type: "message" }] : [{
      type: "function_call", call_id: "call_1", name: "open_activity_card", arguments: JSON.stringify({ query: name }),
    }];
    return new Response(`event: response.completed\ndata: ${JSON.stringify({
      type: "response.completed", response: { id: body.previous_response_id ? "done" : "lookup", output },
    })}\n\n`, { headers: { "Content-Type": "text/event-stream" } });
  });
  try {
    await runAgentTurn({ message: `Informazioni su ${name}`, lang: "it", previousResponseId: null,
      signal: new AbortController().signal, callbacks });
    return callbacks.onCard.mock.calls.map(([card]) => card.id);
  } finally {
    fetch.mockRestore();
  }
}

let owner: string;
let employee: string;
let editorId: number;
beforeAll(async () => {
  vi.stubEnv("OPENAI_BASE_URL", "https://openai.test/v1");
  vi.stubEnv("OPENAI_API_KEY", "test-key");
  vi.stubEnv("AUTH_SECRET", "test-review-secret-with-at-least-32-characters");
  const editorEmail = "redazione@example.test";
  editorId = (await queryOne<{ id: number }>(
    "INSERT INTO users (name, email, password, role) VALUES ($1, $2, $3, 'editor') RETURNING id",
    ["Staff di prova", editorEmail, "unused"],
  ))!.id;
  employee = await createSessionToken({ userId: editorId, email: editorEmail });
  owner = await createSessionToken({ userId: 1, email: "owner@example.test" });
});

afterAll(() => vi.unstubAllEnvs());

describe("staff review and sponsored activity workflow", () => {
  it("holds the activity and payment separately through search, map, agent, and all reporting boundaries", async () => {
    auth.value = employee;
    const invalid = await saveActivityAction(null, {}, form(formInput, { ...payment, plan: "" }));
    expect(invalid).toMatchObject({ ok: false, fieldErrors: { plan: expect.any(String) } });
    expect(await query("SELECT id FROM activities WHERE name = $1", [formInput.name])).toHaveLength(0);

    const id = await newActivity(formInput, payment);
    const [receipt] = (await getActivitySponsorship(id, today)).payments;
    expect(receipt).toMatchObject({ verified: false, recorded_by: "Staff di prova", paid_at: today });
    expect(await searchActivity(formInput.name, "it")).toMatchObject({ status: "not_found" });
    expect(await suggestPlaces(formInput.category, 3, "it")).toEqual([]);
    expect(await getActivityCardById(id, "it")).toBeNull();
    expect((await (await getMap(new Request("http://test/api/activities/map"))).json()).points.map((point: { id: number }) => point.id)).not.toContain(id);
    expect(await runCardTool(formInput.name)).toEqual([]);
    expect((await getSponsorshipWeights([id], today)).get(id)).toBe(0);
    expect((await listPartners()).some((row) => row.id === id)).toBe(false);
    expect((await getActivityReport(id, presetPeriod(30, today)))?.payments).toEqual([]);

    const pageProps = { params: Promise.resolve({ id: String(id) }), searchParams: Promise.resolve({}) };
    const staffEdit = renderToStaticMarkup(await EditActivityPage(pageProps));
    expect(staffEdit).toContain("Non visibile ai visitatori");
    expect(staffEdit).toContain("Un amministratore la verificherà");
    expect(staffEdit).not.toContain("Ritira dalla guida");
    expect(staffEdit).toContain("Creata da Staff di prova");
    expect(staffEdit).not.toContain("Sponsorizzazione");
    expect(staffEdit).not.toContain("Cronologia");
    expect(staffEdit).not.toContain(payment.notes);
    expect(renderToStaticMarkup(await NewActivityPage({ params: Promise.resolve({}), searchParams: Promise.resolve({}) }))).toContain("Tipo di luogo");
    const staffOverview = renderToStaticMarkup(await OverviewPage());
    expect(staffOverview).toContain("Schede aperte oggi");
    expect(staffOverview).not.toContain("Sponsorizzazioni in scadenza");

    const staffList = await listActivities({ q: formInput.name, publication: "draft", completeness: "incomplete" }, false);
    expect(staffList.items).toMatchObject([{ id, published: false, completeness: 5, active_until: null }]);
    expect(JSON.stringify(staffList)).not.toContain(payment.notes);
    expect((await getReviewCount()).status).toBe(403);
    expect((await getPartnersCsv()).status).toBe(403);
    await expect(PartnersPage()).rejects.toThrow("/admin");
    await expect(ReviewPage({ params: Promise.resolve({}), searchParams: Promise.resolve({}) })).rejects.toThrow("/admin");
    await expect(addPaymentAction(id, {}, form(formInput, payment))).rejects.toThrow("Permessi insufficienti");
    await expect(verifyPaymentAction(id, receipt.id)).rejects.toThrow("Permessi insufficienti");
    await expect(saveActivityAction(id, {}, form(formInput, payment))).resolves.toMatchObject({ ok: false });

    const list = (await listPendingReview()).entries;
    const creation = list.find((entry) => entry.entity === "activity" && entry.entity_id === id && entry.action === "create")!;
    const paymentEntry = list.find((entry) => entry.entity === "payment" && entry.entity_id === receipt.id)!;
    expect(creation).toMatchObject({ actor_name: "Staff di prova", actor_role: "editor", action: "create",
      changes: { name: formInput.name, description: formInput.description, published: false } });
    expect(paymentEntry).toMatchObject({ changes: { amount_cents: 92550, paid_at: today, verified_at: null } });

    auth.value = owner;
    const ownerEdit = renderToStaticMarkup(await EditActivityPage({ ...pageProps, searchParams: Promise.resolve({ tab: "amministrazione" }) }));
    expect(ownerEdit).toContain("Cronologia");
    const ownerCard = renderToStaticMarkup(await EditActivityPage(pageProps));
    expect(ownerCard).toContain("Pubblica");
    expect(ownerCard).toContain("Non visibile ai visitatori");
    expect(ownerEdit).toContain(payment.notes);
    expect(renderToStaticMarkup(await OverviewPage())).toContain("Modifiche dello staff da controllare");
    const review = renderToStaticMarkup(await ReviewPage({ params: Promise.resolve({}), searchParams: Promise.resolve({ prima: "non-valido" }) }));
    expect(await reviewEntryAction("non-valido", "approve")).toMatchObject({ ok: false });
    expect(review).toContain("Approva e pubblica");
    expect(review).toContain("Verifica pagamento");
    expect((await (await getReviewCount()).json()).count).toBe(await countPendingReview());
    expect(await bulkApproveAction([creation.id, paymentEntry.id])).toMatchObject({ ok: true, message: "Una modifica approvata." });
    expect(await searchActivity(formInput.name, "it")).toMatchObject({ status: "found", card: { id } });
    expect(await runCardTool(formInput.name)).toEqual([id]);
    expect((await (await getMap(new Request("http://test/api/activities/map"))).json()).points).toContainEqual(expect.objectContaining({ id }));
    expect((await getActivityCardById(id, "it"))?.partner).toBeUndefined();
    expect((await getSponsorshipWeights([id], today)).get(id)).toBe(0);
    const overview = await getSponsorshipOverview(today);
    expect(await verifyPaymentAction(1, receipt.id)).toMatchObject({ ok: false });
    expect(await verifyPaymentAction(id, receipt.id)).toMatchObject({ ok: true });
    expect((await getSponsorshipOverview(today)).monthCents).toBe(overview.monthCents + 92550);
    expect((await getActivitySponsorship(id, today)).payments[0].verified).toBe(true);
    expect((await getSponsorshipWeights([id], today)).get(id)).toBeGreaterThan(0);
    expect((await getActivityCardById(id, "it"))?.partner).toBe(true);
    expect((await listPartners()).find((row) => row.id === id)?.all_cents).toBe(92550);
    expect((await getActivityReport(id, presetPeriod(30, today)))?.payments).toMatchObject([{ id: receipt.id }]);
    expect(await query("SELECT reviewed_by, review_decision FROM admin_audit_log WHERE id = $1", [paymentEntry.id]))
      .toEqual([{ reviewed_by: 1, review_decision: "approve" }]);
  });

  it("stores changed fields in full, preserves later edits on undo, and audits explicit historical restore", async () => {
    auth.value = employee;
    const input = { ...formInput, name: "Orto del Gelsomino" };
    const id = await newActivity(input);
    const long = "Testo redazionale completo, con dettagli per i visitatori.\n".repeat(220).trim();
    expect(await saveActivityAction(id, {}, form({ ...input, description: long }))).toMatchObject({ ok: true });
    const translation = new FormData();
    translation.set("lang", "en");
    translation.set("name", "Jasmine Garden");
    translation.set("description", "A long description");
    expect(await saveTranslationAction(id, {}, translation)).toMatchObject({ ok: true });
    const { entries } = await listPendingReview();
    const update = entries.find((entry) => entry.entity_id === id && entry.source_table === "activities" && entry.action === "update")!;
    expect(update.changes).toEqual({ description: { before: input.description, after: long } });
    expect(entries.find((entry) => entry.entity_id === id && entry.source_table === "activity_translations")).toMatchObject({
      action: "create", subject_key: "en", changes: { name: "Jasmine Garden" },
    });
    expect(await activityAuthorship(id)).toMatchObject({ created: { name: "Staff di prova" }, updated: { name: "Staff di prova" } });
    await expect(restoreActivityTextAction(id, update.id)).rejects.toThrow("Permessi insufficienti");

    auth.value = owner;
    expect(await reviewEntryAction(update.id, "undo")).toMatchObject({ ok: true });
    expect((await activityHistory(id)).entries[0]).toMatchObject({
      actor_role: "admin", changes: { description: { before: long, after: input.description } },
    });
    expect(await saveActivityAction(id, {}, form({ ...input, description: "Correzione dell’amministratore." }))).toMatchObject({ ok: true });
    expect(await restoreActivityTextAction(id, update.id)).toMatchObject({ ok: true });
    expect((await activityHistory(id)).entries[0]).toMatchObject({
      actor_role: "admin", changes: { description: { before: "Correzione dell’amministratore.", after: input.description } },
    });
    expect(await queryOne("SELECT reviewed_at IS NOT NULL AS reviewed, reviewed_by FROM admin_audit_log WHERE entity_id = $1 AND actor_role = 'admin' ORDER BY id DESC LIMIT 1", [id]))
      .toEqual({ reviewed: true, reviewed_by: 1 });

    auth.value = employee;
    expect(await saveActivityAction(id, {}, form({ ...input, description: "Testo da controllare" }))).toMatchObject({ ok: true });
    const stale = (await activityHistory(id)).entries[0];
    auth.value = owner;
    expect(await saveActivityAction(id, {}, form({ ...input, description: "Revisione del proprietario" }))).toMatchObject({ ok: true });
    expect(await reviewEntryAction(stale.id, "undo")).toMatchObject({ ok: false });
    expect((await listPendingReview()).entries.some((entry) => entry.id === stale.id)).toBe(true);
  });

  it("keeps a rejected staff duplicate as an archived draft and keeps admin creations as drafts until published", async () => {
    auth.value = employee;
    await query("UPDATE activities SET kind = $2, latitude = 37.852, longitude = 15.292, audio_guide_text = $3 WHERE id = $1",
      [1, "monument", "Il teatro greco romano di Taormina guarda il mare e l'Etna. ".repeat(4)]);
    await query("INSERT INTO activity_images (activity_id, image_url, description, is_main) VALUES (1, 'https://example.test/teatro.jpg', 'La cavea del teatro', true)");
    await query("UPDATE activity_images SET description = 'Il teatro antico' WHERE activity_id = 1 AND NULLIF(btrim(description), '') IS NULL");
    await expect(duplicateActivityAction(1)).rejects.toThrow(/duplicated=1/);
    const created = (await listPendingReview()).entries.find((entry) => entry.source_table === "activities" && entry.action === "create"
      && entry.changes?.name === "Teatro Antico di Taormina (copia)")!;
    expect(created.changes?.published).toBe(false);
    auth.value = owner;
    expect(await reviewEntryAction(created.id, "undo")).toMatchObject({ ok: true });
    expect(await getActivityCardById(created.entity_id, "it")).toBeNull();
    expect(await activityAuthorship(created.entity_id)).toMatchObject({ created: { archived: true } });
    expect(await publishArchivedDraftAction(created.entity_id)).toMatchObject({ ok: true });
    expect(await getActivityCardById(created.entity_id, "it")).toMatchObject({ id: created.entity_id });
    const id = await newActivity({ ...formInput, name: "Giardino dell’Amministratore" }, payment);
    expect(await getActivityCardById(id, "it")).toBeNull();
    expect(await setActivityPublishedAction(id, true)).toMatchObject({ ok: true });
    expect(await getActivityCardById(id, "it")).toMatchObject({ id, partner: true });
    expect((await getActivitySponsorship(id, today)).payments[0].verified).toBe(true);
  });

  it("publishes only complete cards, only for administrators, and takes cards out of the guide", async () => {
    auth.value = owner;
    const id = await newActivity({ ...formInput, name: "Belvedere incompleto", description: "Troppo corto.", images: [] });
    expect(await getActivityCardById(id, "it")).toBeNull();
    const refused = await setActivityPublishedAction(id, true);
    expect(refused).toMatchObject({ ok: false, message: expect.stringContaining("testo per taoleia") });
    expect(refused.message).toContain("almeno una foto");
    expect(await getActivityCardById(id, "it")).toBeNull();

    await saveActivityAction(id, {}, form({ ...formInput, name: "Belvedere incompleto" }));
    auth.value = employee;
    await query("UPDATE users SET role = 'editor' WHERE id = $1", [editorId]);
    expect(await setActivityPublishedAction(id, true)).toMatchObject({ ok: false, message: expect.stringContaining("amministratore") });
    auth.value = owner;
    expect(await setActivityPublishedAction(id, true)).toMatchObject({ ok: true });
    expect(await getActivityCardById(id, "it")).toMatchObject({ id });
    expect(await setActivityPublishedAction(id, false)).toMatchObject({ ok: true });
    expect(await getActivityCardById(id, "it")).toBeNull();
  });

  it("preserves old verification, undoes image-only changes and keeps secrets out of the audit", async () => {
    const old = await queryOne("SELECT verified_at, verification_required FROM verified_activity_payments WHERE activity_id = 2 AND id = 1");
    expect(old).toEqual({ verified_at: null, verification_required: false });
    expect(ActivityInput.safeParse(formInput).success).toBe(true);
    auth.value = employee;
    const edited = { ...formInput, name: "Vivaio delle Rose",
      images: [{ url: "https://example.test/rose.jpg", description: "Rose in fiore", is_main: true }] };
    const id = await newActivity(edited);
    const images = (await activityHistory(id)).entries[0];
    expect(images.changes).toMatchObject({
      images: { before: [], after: [{ image_url: "https://example.test/rose.jpg", description: "Rose in fiore" }] },
    });
    const secret = await queryOne<{ sanitized: unknown }>(
      "SELECT audit_safe_row($1::jsonb) AS sanitized",
      [JSON.stringify({ password: "omesso", updated_at: "omesso", description: "intera", nested: [{ access_token: "omesso", name: "visibile" }] })],
    );
    expect(secret?.sanitized).toEqual({ description: "intera", nested: [{ name: "visibile" }] });
    const rejected = await newActivity({ ...formInput, name: "Ricevuta da rifiutare" }, payment);
    const [receipt] = (await getActivitySponsorship(rejected, today)).payments;
    const pending = (await listPendingReview()).entries.find((entry) => entry.entity === "payment" && entry.entity_id === receipt.id)!;
    await query("UPDATE users SET role = 'admin' WHERE id = $1", [editorId]);
    expect((await getActivitySponsorship(rejected, today)).payments[0].verified).toBe(false);
    expect((await activityHistory(id)).entries[0].actor_role).toBe("editor");
    auth.value = owner;
    expect(await reviewEntryAction(images.id, "undo")).toMatchObject({ ok: true });
    expect((await getActivity(id))?.images).toEqual([]);
    expect((await activityHistory(id)).entries[0].changes).toMatchObject({
      images: { before: [{ description: "Rose in fiore" }], after: [] },
    });
    expect(await reviewEntryAction(pending.id, "undo")).toMatchObject({ ok: true });
    expect((await getActivitySponsorship(rejected, today)).payments).toEqual([]);
  });

  it("rolls back the new activity and its audit when the payment insert fails", async () => {
    const input = ActivityInput.parse({ ...formInput, name: "Scheda da annullare" });
    await expect(saveActivity(null, input, { userId: 1, email: "owner@example.test" }, {
      amount: 100, paid_at: today, period_start: today, period_end: "2000-01-01", plan: "Plus", notes: "Prova",
    })).rejects.toMatchObject({ code: "23514" });
    expect(await query("SELECT id FROM activities WHERE name = $1", [input.name])).toEqual([]);
    expect(await query("SELECT id FROM admin_audit_log WHERE changes->>'name' = $1", [input.name])).toEqual([]);
  });
  it("requires a real payment for a new business and keeps the editor draft private until approval", async () => {
    auth.value = employee;
    // The earlier role-change test deliberately promoted this account.
    await query("UPDATE users SET role = 'editor' WHERE id = $1", [editorId]);
    const input = { ...formInput, name: "Ristorante della Luna", kind: "restaurant" };
    expect(await saveActivityAction(null, {}, form({ ...input, kind: "" }))).toMatchObject({ ok: false });
    expect(await saveActivityAction(null, {}, form({ ...input, kind: null })))
      .toMatchObject({ ok: false, message: "Scegli un tipo di luogo." });
    expect(await saveActivityAction(null, {}, form(input))).toMatchObject({ ok: false, message: expect.stringContaining("pagamento") });
    expect(await saveActivityAction(null, {}, form(input, { ...payment, amount: "0" })))
      .toMatchObject({ ok: false, fieldErrors: { amount: expect.any(String) } });
    expect(await saveActivityAction(null, {}, form(input, { ...payment, paid_at: "" })))
      .toMatchObject({ ok: false, fieldErrors: { paid_at: expect.any(String) } });
    expect(await saveActivityAction(null, {}, form(input, { ...payment, period_end: "" })))
      .toMatchObject({ ok: false, fieldErrors: { period_end: expect.any(String) } });
    expect(await query("SELECT id FROM activities WHERE name = $1", [input.name])).toEqual([]);

    const id = await newActivity(input, { ...payment, notes: "" });
    const [receipt] = (await getActivitySponsorship(id, today)).payments;
    const entries = (await listPendingReview()).entries;
    const creation = entries.find((entry) => entry.entity === "activity" && entry.entity_id === id && entry.action === "create")!;
    expect(receipt.verified).toBe(false);
    expect(await getActivityCardById(id, "it")).toBeNull();

    auth.value = owner;
    expect(await reviewEntryAction(creation.id, "approve")).toMatchObject({ ok: false });
    expect(await bulkApproveAction([creation.id])).toMatchObject({ ok: true, message: "0 modifiche approvate." });
    expect(await verifyPaymentAction(id, receipt.id)).toMatchObject({ ok: true });
    expect(await getActivityCardById(id, "it")).toBeNull();
    expect(await reviewEntryAction(creation.id, "approve")).toMatchObject({ ok: true });
    expect(await getActivityCardById(id, "it")).toMatchObject({ id, partner: true });

    expect(await duplicateActivityAction(id)).toMatchObject({ ok: false });
    await expect(duplicateActivityAction(id, {}, form(input, payment))).rejects.toThrow(/duplicated=1/);
    const copy = await queryOne<{ id: number }>("SELECT id FROM activities WHERE name = $1", [`${input.name} (copia)`]);
    expect((await getActivitySponsorship(copy!.id, today)).payments).toMatchObject([{ verified: true, amount_cents: 92550 }]);
  });

  it("keeps generic listings visible and enforces payment when classifying a generic or public place as commercial", async () => {
    auth.value = owner;
    // The fixture has active legacy coverage for 2, expired coverage for 4.
    const generic = await listActivities({ classification: "unclassified" });
    expect(generic.items).toEqual(expect.arrayContaining([
      expect.objectContaining({ id: 2, published: true }), expect.objectContaining({ id: 4, published: true }),
    ]));
    expect((await getActivityCardById(4, "it"))?.kind).toBeNull();
    for (const [id, eligible] of [[2, true], [4, false]] as const) {
      const row = (await getActivity(id))!;
      expect(await saveActivityAction(id, {}, form({ ...formInput, name: row.name, kind: "hotel" }))).toMatchObject({ ok: eligible });
      expect((await getActivity(id))?.kind).toBe(eligible ? "hotel" : null);
      expect((await getActivity(id))?.published).toBe(true);
    }

    const place = { ...formInput, name: "Parco sul Belvedere", kind: "park" };
    const id = await newActivity(place);
    const business = { ...place, kind: "wellness" };
    expect(await saveActivityAction(id, {}, form(business))).toMatchObject({ ok: false });
    expect((await getActivitySponsorship(id, today)).payments).toEqual([]);
    auth.value = employee;
    expect(await saveActivityAction(id, {}, form(business, payment))).toMatchObject({ ok: true });
    expect((await getActivity(id))?.kind).toBe("wellness");
    const [receipt] = (await getActivitySponsorship(id, today)).payments;
    expect(receipt.verified).toBe(false);

    // Reclassifying away and back still requires a verified active payment.
    expect(await saveActivityAction(id, {}, form(place))).toMatchObject({ ok: true });
    expect(await saveActivityAction(id, {}, form(business))).toMatchObject({ ok: false });
    auth.value = owner;
    expect(await verifyPaymentAction(id, receipt.id)).toMatchObject({ ok: true });
    expect(await saveActivityAction(id, {}, form(business))).toMatchObject({ ok: true });
  });

});
