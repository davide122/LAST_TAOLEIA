import { beforeEach, describe, expect, it, vi } from "vitest";
import { OUTREACH_BATCH_CAP } from "@/lib/outreach-batch";
import { POST as unsubscribePost } from "@/app/api/outreach/disiscrizione/[token]/route";
import { query, queryOne } from "../db";
import { composeOutreach } from "./compose";
import {
  dailyOutreachUsage, getContact, outreachSettings, saveContactEmail, saveOutreachDraft, setManualOutreachStatus, updateOutreachSettings,
} from "./contacts";
import { planOutreach, runOutreach, sendOutreachTest } from "./send";

const { legal, sendMail, pause, recordOpenAi } = vi.hoisted(() => ({
  legal: { isDraft: false, controller: "Taoleia Test S.r.l.", vat: "12345678901", address: "Via Esempio, Taormina", email: "privacy@example.test" },
  sendMail: vi.fn(),
  pause: vi.fn().mockResolvedValue(undefined),
  recordOpenAi: vi.fn(),
}));
vi.mock("@/lib/legal", () => ({ LEGAL: legal }));
vi.mock("../mail", () => ({ smtpTransport: () => ({ from: { name: "Taoleia", address: "smtp@example.test" }, client: { sendMail } }) }));
vi.mock("node:timers/promises", () => ({ setTimeout: pause }));
vi.mock("../usage", () => ({ recordOpenAi }));

const now = new Date("2026-06-09T08:00:00Z");
const actor = { userId: 1, email: "admin@taoleia.test", role: "admin" } as const;
const body = "Buongiorno, sono Taoleia. <strong>Volevo presentarvi la mia proposta!</strong>";
const draft = { subject: "Un saluto da Taoleia", body };

function contact(email: string, { consent = "Consenso registrato il 1 giugno", status = "ready", sentAt = null }: {
  consent?: string | null; status?: string; sentAt?: string | null;
} = {}) {
  return queryOne<{ id: number; unsubscribe_token: string; updated_at: string }>(
    `INSERT INTO outreach_contacts
      (business_name, email, status, generated_at, subject, body, consent_evidence, sent_at, public_email)
      VALUES ($1, $1, $2, now(), $3, $4, $5, $6, true) RETURNING id, unsubscribe_token, updated_at::text`,
    [email, status, draft.subject, body, consent, sentAt],
  ).then((row) => row!);
}

beforeEach(() => {
  legal.isDraft = false;
  vi.stubEnv("NEXT_PUBLIC_BASE_URL", "https://taoleia.example");
  vi.stubEnv("LEADS_NOTIFY_EMAIL", "owner@example.test");
  vi.stubEnv("SEED_ADMIN_EMAIL", "admin@example.test");
  sendMail.mockReset().mockResolvedValue({ accepted: ["<recipient>"], rejected: [] });
  pause.mockReset().mockResolvedValue(undefined);
  recordOpenAi.mockReset();
});

describe("outreach delivery", () => {
  beforeEach(async () => {
    await query("TRUNCATE outreach_contacts, outreach_suppressions RESTART IDENTITY");
    await query("DELETE FROM admin_audit_log WHERE entity = 'outreach'");
    await query("UPDATE outreach_settings SET enabled = false, daily_limit = 15, run_id = NULL, running_until = NULL");
  });

  it("defaults to disabled and blocks sends with incomplete sender details", async () => {
    const first = await contact("first@example.test");
    expect(await outreachSettings()).toEqual({ enabled: false, daily_limit: 15 });
    expect(await runOutreach([first], actor, now)).toMatchObject({ message: expect.stringContaining("disattivato") });
    await updateOutreachSettings({ enabled: true, daily_limit: 15 });
    legal.isDraft = true;
    expect(await runOutreach([first], actor, now)).toMatchObject({ message: expect.stringContaining("dati del mittente") });
    expect(sendMail).not.toHaveBeenCalled();
  });

  it("refuses evenings, early mornings and weekends in Rome", async () => {
    await updateOutreachSettings({ enabled: true, daily_limit: 15 });
    const first = await contact("first@example.test");
    for (const date of ["2026-06-09T06:59:59Z", "2026-06-09T16:00:00Z", "2026-06-13T10:00:00Z", "2026-12-01T17:00:00Z"]) {
      const outside = new Date(date);
      expect(await planOutreach({ next: 1 }, outside)).toMatchObject({ recipients: [], message: expect.stringContaining("ora di Roma") });
      expect(await runOutreach([first], actor, outside)).toMatchObject({
        outcomes: [{ id: first.id, status: "skipped", reason: expect.stringContaining("ora di Roma") }],
      });
    }
    expect(sendMail).not.toHaveBeenCalled();
  });

  it("enforces approval, consent, suppression and idempotent one-click unsubscribe even when the request includes those IDs", async () => {
    await updateOutreachSettings({ enabled: true, daily_limit: 15 });
    const blocked = await contact("blocked@example.test");
    const noConsent = await contact("public-only@example.test", { consent: null });
    const unapproved = await contact("draft@example.test", { status: "new" });
    const optedOut = await contact("opted-out@example.test");
    const eligible = await contact("eligible@example.test");
    await query("INSERT INTO outreach_suppressions (email, reason) VALUES ('blocked@example.test', 'manual')");
    const url = `https://taoleia.example/api/outreach/disiscrizione/${optedOut.unsubscribe_token}`;
    const context = { params: Promise.resolve({ token: optedOut.unsubscribe_token }) };
    const post = (value: string) => POSTUnsubscribe(url, value, context);

    expect((await post("invalid")).status).toBe(400);
    expect((await getContact(optedOut.id))?.status).toBe("ready");
    expect((await post("One-Click")).status).toBe(204);
    expect((await post("One-Click")).status).toBe(204);
    expect(await getContact(optedOut.id)).toMatchObject({ status: "unsubscribed" });
    expect(await query("SELECT reason FROM outreach_suppressions WHERE email = 'opted-out@example.test'")).toEqual([{ reason: "unsubscribe" }]);
    expect(await planOutreach({ next: 5 }, now)).toMatchObject({ recipients: [{ id: eligible.id }] });
    expect(await runOutreach([blocked, noConsent, unapproved, optedOut, eligible], actor, now)).toMatchObject({
      outcomes: [
        { id: blocked.id, status: "skipped", reason: expect.stringContaining("escluso") },
        { id: noConsent.id, status: "skipped", reason: expect.stringContaining("consenso") },
        { id: unapproved.id, status: "skipped", reason: expect.stringContaining("approvata") },
        { id: optedOut.id, status: "skipped", reason: expect.stringContaining("escluso") },
        { id: eligible.id, status: "sent" },
      ],
    });
    expect(sendMail).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ to: "eligible@example.test" }));
  });

  it("never substitutes a queue contact if a confirmed draft changes or a contact unsubscribes", async () => {
    await updateOutreachSettings({ enabled: true, daily_limit: 3 });
    const changed = await contact("changed@example.test");
    const optedOut = await contact("opted-out@example.test");
    const next = await contact("next@example.test");
    const plan = await planOutreach({ next: 2 }, now);
    expect(plan.recipients.map(({ id }) => id)).toEqual([changed.id, optedOut.id]);

    expect(await saveOutreachDraft(changed.id, { ...draft, subject: "Nuovo oggetto" }, "ready", actor, changed.updated_at)).toBe(true);
    const url = `https://taoleia.example/api/outreach/disiscrizione/${optedOut.unsubscribe_token}`;
    await POSTUnsubscribe(url, "One-Click", { params: Promise.resolve({ token: optedOut.unsubscribe_token }) });

    expect(await runOutreach(plan.recipients, actor, now)).toMatchObject({
      outcomes: [
        { id: changed.id, status: "skipped", reason: expect.stringContaining("cambiata") },
        { id: optedOut.id, status: "skipped", reason: expect.stringContaining("escluso") },
      ],
    });
    expect(await getContact(next.id)).toMatchObject({ status: "ready", sent_at: null });
    expect(sendMail).not.toHaveBeenCalled();
  });

  it("sends a business only once across concurrent batches and later status changes", async () => {
    await updateOutreachSettings({ enabled: true, daily_limit: 2 });
    const first = await contact("first@example.test");
    const batches = await Promise.all([runOutreach([first], actor, now), runOutreach([first], actor, now)]);
    expect(batches.flatMap(({ outcomes }) => outcomes).map(({ status }) => status).sort()).toEqual(["sent", "skipped"]);
    expect(sendMail).toHaveBeenCalledTimes(1);
    expect(await setManualOutreachStatus(first.id, "replied", actor)).toBe(true);
    expect(await setManualOutreachStatus(first.id, "new", actor)).toBe(false);
    expect(await runOutreach([first], actor, new Date("2026-06-10T08:00:00Z"))).toMatchObject({
      outcomes: [{ id: first.id, status: "skipped", reason: expect.stringContaining("già inviata") }],
    });
    expect(sendMail).toHaveBeenCalledTimes(1);
    expect(await query(`SELECT actor_id, changes FROM admin_audit_log WHERE entity = 'outreach' AND changes ? 'sent_at'`)).toEqual([
      { actor_id: actor.userId, changes: expect.objectContaining({ status: { before: "ready", after: "sent" } }) },
    ]);
  });

  it("counts earlier sends on the Rome calendar day and enforces the limit after confirmation", async () => {
    await updateOutreachSettings({ enabled: true, daily_limit: 4 });
    await contact("yesterday@example.test", { status: "sent", sentAt: "2026-06-08T21:59:00Z" });
    await contact("midnight@example.test", { status: "sent", sentAt: "2026-06-08T22:00:00Z" });
    const first = await contact("first@example.test");
    const second = await contact("second@example.test");
    const third = await contact("third@example.test");

    expect(await dailyOutreachUsage(now)).toEqual({ sent: 1, used: 1 });
    const plan = await planOutreach({ ids: [second.id, first.id, third.id] }, now);
    expect(plan.recipients.map(({ id }) => id)).toEqual([second.id, first.id, third.id]);
    await updateOutreachSettings({ enabled: true, daily_limit: 3 });
    expect(await runOutreach(plan.recipients, actor, now)).toMatchObject({
      outcomes: [
        { id: second.id, status: "sent" }, { id: first.id, status: "sent" },
        { id: third.id, status: "skipped", reason: "Limite giornaliero raggiunto." },
      ],
    });
    expect(pause).toHaveBeenCalled();
    expect(await dailyOutreachUsage(now)).toEqual({ sent: 3, used: 3 });
    expect(await getContact(third.id)).toMatchObject({ status: "ready" });
    expect(sendMail.mock.calls.map(([mail]) => mail.to)).toEqual(["second@example.test", "first@example.test"]);
  });

  it("caps each batch and lets staff confirm the remaining queue in a second batch", async () => {
    await updateOutreachSettings({ enabled: true, daily_limit: 40 });
    const contacts = [];
    for (let index = 0; index <= OUTREACH_BATCH_CAP; index++) contacts.push(await contact(`contact-${index}@example.test`));
    const oversized = await runOutreach(contacts, actor, now);
    expect(oversized).toMatchObject({ outcomes: [], message: expect.stringContaining(String(OUTREACH_BATCH_CAP)) });
    expect(sendMail).not.toHaveBeenCalled();

    const plan = await planOutreach({ next: OUTREACH_BATCH_CAP }, now);
    expect(plan.recipients).toHaveLength(OUTREACH_BATCH_CAP);
    expect((await runOutreach(plan.recipients, actor, now)).outcomes.every(({ status }) => status === "sent")).toBe(true);
    expect(sendMail).toHaveBeenCalledTimes(OUTREACH_BATCH_CAP);

    const remainder = await planOutreach({ next: OUTREACH_BATCH_CAP }, now);
    expect(remainder.recipients).toHaveLength(1);
    expect(await runOutreach(remainder.recipients, actor, now)).toMatchObject({ outcomes: [{ status: "sent" }] });
    expect(sendMail).toHaveBeenCalledTimes(OUTREACH_BATCH_CAP + 1);
  });

  it("leaves the remaining contacts available when the batch runs out of time", async () => {
    await updateOutreachSettings({ enabled: true, daily_limit: 2 });
    const first = await contact("first@example.test");
    const second = await contact("second@example.test");
    const elapsed = vi.spyOn(performance, "now").mockReturnValue(0);
    pause.mockImplementationOnce(async () => { elapsed.mockReturnValue(61_000); });
    try {
      expect(await runOutreach([first, second], actor, now)).toMatchObject({
        outcomes: [{ id: first.id, status: "sent" }, { id: second.id, status: "skipped", reason: expect.stringContaining("Tempo") }],
      });
    } finally {
      elapsed.mockRestore();
    }
    expect(await getContact(second.id)).toMatchObject({ status: "ready", send_claimed_at: null });
    expect(sendMail).toHaveBeenCalledTimes(1);
  });

  it("suppresses permanent recipient rejections and stops the batch on a transient error", async () => {
    await updateOutreachSettings({ enabled: true, daily_limit: 3 });
    const bounced = await contact("bounced@example.test");
    const transient = await contact("later@example.test");
    const waiting = await contact("waiting@example.test");
    sendMail.mockRejectedValueOnce(Object.assign(new Error("recipient rejected"), { command: "RCPT TO", responseCode: 550 }));
    sendMail.mockRejectedValueOnce(Object.assign(new Error("server temporarily unavailable"), { command: "DATA", responseCode: 451 }));
    expect(await runOutreach([bounced, transient, waiting], actor, now)).toMatchObject({
      outcomes: [
        { id: bounced.id, status: "failed", reason: expect.stringContaining("rifiutato") },
        { id: transient.id, status: "failed", reason: expect.stringContaining("resta in coda") },
        { id: waiting.id, status: "skipped", reason: expect.stringContaining("interrotto") },
      ],
    });
    expect(await getContact(bounced.id)).toMatchObject({ status: "bounced" });
    expect(await getContact(transient.id)).toMatchObject({ status: "ready", last_error: expect.any(String), send_claimed_at: null });
    expect(await getContact(waiting.id)).toMatchObject({ status: "ready", last_error: null });
    expect(await query("SELECT email, reason FROM outreach_suppressions")).toEqual([{ email: "bounced@example.test", reason: "bounce" }]);

    const plan = await planOutreach({ next: 3 }, now);
    expect((await runOutreach(plan.recipients, actor, now)).outcomes).toMatchObject([{ status: "sent" }, { status: "sent" }]);
    expect(sendMail.mock.calls.map(([mail]) => mail.to)).toEqual([
      "bounced@example.test", "later@example.test", "later@example.test", "waiting@example.test",
    ]);
  });

  it("blocks re-sending a contact if the SMTP outcome is ambiguous", async () => {
    await updateOutreachSettings({ enabled: true, daily_limit: 2 });
    const first = await contact("first@example.test");
    sendMail.mockRejectedValueOnce(Object.assign(new Error("timeout after DATA"), {
      code: "ETIMEDOUT", command: "CONN", timeoutType: "SOCKET_TIMEOUT",
    }));
    expect(await runOutreach([first], actor, now)).toMatchObject({ outcomes: [{ status: "failed", reason: expect.stringContaining("incerto") }] });
    expect(await getContact(first.id)).toMatchObject({ status: "ready", last_error: expect.stringContaining("incerto"), send_claimed_at: expect.any(String) });
    expect(await dailyOutreachUsage(now)).toEqual({ sent: 0, used: 1 });
    expect(await runOutreach([first], actor, new Date("2026-06-10T08:00:00Z"))).toMatchObject({ outcomes: [{ status: "skipped" }] });
    expect(sendMail).toHaveBeenCalledTimes(1);
  });

  it("invalidates consent when the address changes and audits the edit", async () => {
    const first = await contact("first@example.test");
    expect(await saveContactEmail(first.id, "other@example.test", actor)).toBe(true);
    expect(await getContact(first.id)).toMatchObject({ status: "new", consent_evidence: null, public_email: false });
    expect(await saveOutreachDraft(first.id, draft, "ready", actor)).toBe(false);
    expect(await query("SELECT actor_id, changes FROM admin_audit_log WHERE entity = 'outreach'")).toEqual([
      { actor_id: 1, changes: expect.objectContaining({ email: { before: "first@example.test", after: "other@example.test" } }) },
    ]);
  });

  it("always appends the branded footer and headers and isolates owner tests", async () => {
    await updateOutreachSettings({ enabled: true, daily_limit: 1 });
    const first = await contact("first@example.test");
    await runOutreach([first], actor, now);
    const [message] = sendMail.mock.calls[0];
    expect(message).toMatchObject({
      to: "first@example.test", replyTo: "owner@example.test",
      headers: {
        "List-Unsubscribe": `<https://taoleia.example/api/outreach/disiscrizione/${first.unsubscribe_token}>`,
        "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
      },
    });
    for (const content of [message.text, message.html]) {
      expect(content).toContain(legal.controller);
      expect(content).toContain(legal.vat);
      expect(content).toContain(legal.address);
      expect(content).toContain("recapito pubblico");
      expect(content).toContain(`https://taoleia.example/disiscrizione/${first.unsubscribe_token}`);
      expect(content).toContain("https://taoleia.example/per-le-attivita");
    }
    expect(message.html).toContain("https://taoleia.example/taoleia-rest-hd.webp");
    expect(message.html).toContain("&lt;strong&gt;");
    await sendOutreachTest({ ...draft, public_email: true });
    const [test] = sendMail.mock.calls[1];
    expect(test).toMatchObject({ to: "owner@example.test", subject: `[Prova] ${draft.subject}` });
    expect(test.headers["List-Unsubscribe"]).not.toContain(first.unsubscribe_token);
    expect(await dailyOutreachUsage(now)).toEqual({ sent: 1, used: 1 });
  });
});

function POSTUnsubscribe(url: string, value: string, context: RouteContext<"/api/outreach/disiscrizione/[token]">) {
  return unsubscribePost(new Request(url, { method: "POST", body: new URLSearchParams({ "List-Unsubscribe": value }) }), context);
}

describe("outreach composition", () => {
  it("records OpenAI usage even if the response contains no usable draft", async () => {
    vi.stubEnv("OPENAI_API_KEY", "fake-test-key");
    const usage = { input_tokens: 70, output_tokens: 18 };
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json({ output: [], usage })));
    try {
      await composeOutreach({ business_name: "Attività demo", category: null, zone: null, reason: null });
      expect(recordOpenAi).toHaveBeenCalledExactlyOnceWith("outreach", expect.any(String), usage);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("writes a personalized fallback when OpenAI fails", async () => {
    vi.stubEnv("OPENAI_API_KEY", "fake-test-key");
    const fetch = vi.fn().mockRejectedValue(new Error("offline"));
    vi.stubGlobal("fetch", fetch);
    try {
      const email = await composeOutreach({
        business_name: "Trattoria del Porto", category: "Cucina di mare", zone: "Mazzarò", reason: "Pranzo dopo il mare",
      });
      expect(fetch).toHaveBeenCalledOnce();
      expect(JSON.parse(fetch.mock.calls[0][1].body).text.format).toMatchObject({ type: "json_schema", strict: true });
      expect(email.subject).toContain("Taoleia");
      expect(email.body).toContain("Trattoria del Porto");
      expect(email.body).toContain("Cucina di mare");
      expect(email.body).toContain("Mazzarò");
      expect(email.body).toContain("https://taoleia.example/per-le-attivita");
      expect(email.body.split(/\s+/).length).toBeLessThanOrEqual(150);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
