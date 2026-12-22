import { beforeAll, describe, expect, it, vi } from "vitest";
import { createSessionToken, createPartnerToken, verifyPartnerToken, verifySessionToken } from "../auth/session";
import { query } from "../db";
import { BookingFilters, BookingInput } from "../bookings/input";
import { createBooking, decideBooking, listPartnerBookings } from "../bookings/repository";
import { setPartnerSettings } from "../settings";
import { dateInRome } from "../sponsorship/dates";
import { authenticatePartner, createPartnerAccount, replaceTemporaryPassword, resetPartnerPassword } from "./accounts";
import { getPartnerPosition, getPartnerQuestions, getPartnerStats, getPartnerSponsorship } from "./dashboard";
import { requirePartnerApi } from "./guard";

const request = vi.hoisted(() => ({ token: "" }));
const { sendMail } = vi.hoisted(() => ({ sendMail: vi.fn().mockResolvedValue({ accepted: ["demo@example.test"] }) }));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => ({ value: request.token }) }) }));
vi.mock("nodemailer", () => ({ default: { createTransport: () => ({ sendMail }) } }));

beforeAll(() => {
  vi.stubEnv("AUTH_SECRET", "test-partner-secret-that-is-long-enough-for-hs256");
});

const admin = { userId: 1, email: "admin@taoleia.test" };
const account = { name: "Partner Demo", email: "partner@example.test" };

function bookingInput(activityId: number, name: string) {
  return {
    activityId, requestKey: crypto.randomUUID(), visitorName: name, email: "demo@example.test",
    date: dateInRome(), time: "20:30", partySize: 2, language: "en" as const, consent: true as const,
  };
}

describe("partner authorization and tenancy", () => {
  it("uses a separate audience, consumes temporary credentials and revokes sessions on reset", async () => {
    const password = (await createPartnerAccount(1, account, admin))!;
    const credentials = { email: account.email, password };
    const temporary = (await authenticatePartner(credentials))!;
    expect(temporary).toMatchObject({ activityId: 1, mustChangePassword: true });
    expect(await authenticatePartner(credentials)).toBeNull();

    request.token = await createPartnerToken(temporary);
    expect(await verifySessionToken(request.token)).toBeNull();
    expect(await verifyPartnerToken(await createSessionToken(admin))).toBeNull();
    expect(await requirePartnerApi()).toMatchObject({ status: 401 });
    expect(await requirePartnerApi(true)).toMatchObject({ activityId: 1 });

    const session = (await replaceTemporaryPassword(temporary, "a-long-test-password"))!;
    request.token = await createPartnerToken({ ...session, activityId: 2 });
    expect(await requirePartnerApi()).toMatchObject({ status: 401 });
    request.token = await createPartnerToken(session);
    expect(await requirePartnerApi()).toMatchObject(session);
    await resetPartnerPassword(session.activityId, session.userId, admin);
    expect(await requirePartnerApi()).toMatchObject({ status: 401 });
  });

  it("scopes stats, questions, sponsorship, booking list, CSV and decisions to the signed activity", async () => {
    const partner = { ...account, email: "partner-isola@example.test" };
    const password = (await createPartnerAccount(2, partner, admin))!;
    const temporary = (await authenticatePartner({ email: partner.email, password }))!;
    const session = (await replaceTemporaryPassword(temporary, "another-long-password"))!;
    request.token = await createPartnerToken(session);
    const authenticated = await requirePartnerApi();
    if (authenticated instanceof Response) throw new Error("Partner session was not authorized");

    await query("UPDATE activities SET attributes = $1 WHERE id = ANY($2::int[])", [{ reservable: true }, [1, 2]]);
    await query("UPDATE activities SET category = $1 WHERE id = ANY($2::int[])", ["Visite", [1, 2]]);
    await query(`INSERT INTO conversation_messages (conversation_id, role, content, metadata) VALUES
        (1, 'user', $1, null), (1, 'assistant', '', $2),
        (1, 'user', $3, null), (1, 'assistant', '', $4)`,
    ["Dove si trova Segreto?", { cards: [{ id: 1 }, { id: 1 }], suggestions: [1, 2] },
      "Come visitare? Mario mario@example.test 192.0.2.1 33a077b1-7950-4c44-8a01-dc90bd8b5013",
      { cards: [{ id: 2 }], suggestions: [1] }]);
    expect(await getPartnerStats(authenticated, 7)).toMatchObject({ current: 1, previous: 0 });
    expect(await getPartnerPosition(authenticated)).toEqual({ category: "Visite", rank: 2, places: 2, share: 1 / 3 });
    expect(await getPartnerQuestions(authenticated)).toEqual(["Come visitare? …"]);
    expect(await getPartnerSponsorship(authenticated)).toMatchObject({ name: "Isola Bella", amount_cents: expect.any(Number) });
    await setPartnerSettings(false, "rinnovi@example.test");
    expect(await getPartnerSponsorship(authenticated)).toMatchObject({ name: "Isola Bella", amount_cents: null });

    const other = await createBooking(BookingInput.parse(bookingInput(1, "Visitatrice esterna")));
    const ownInput = BookingInput.parse(bookingInput(2, "Visitatrice di Isola Bella"));
    const own = await createBooking(ownInput);
    expect(await createBooking(ownInput)).toEqual({ status: "replay" });
    if (other.status !== "created" || own.status !== "created") throw new Error("Test bookings were not created");

    const filters = BookingFilters.parse({});
    expect((await listPartnerBookings(authenticated, filters)).map((row) => row.id)).toEqual([own.booking.id]);
    const actor = { via: "partner" as const, session: authenticated };
    expect(await decideBooking(actor, other.booking.id, { decision: "declined" })).toBeNull();
    const { GET } = await import("@/app/api/partner/bookings/export/route");
    const exportResponse = await GET(new Request("https://taoleia.test/api/partner/bookings/export?activityId=1"));
    expect(exportResponse.headers.get("Cache-Control")).toBe("private, no-store");
    const csv = await exportResponse.text();
    expect(csv).toContain(own.booking.visitor_name);
    expect(csv).not.toContain(other.booking.visitor_name);
    const results = await Promise.all([
      decideBooking(actor, own.booking.id, { decision: "confirmed" }),
      decideBooking(actor, own.booking.id, { decision: "declined" }),
    ]);
    expect(results.filter(Boolean)).toHaveLength(1);
  });

  it("requires consent, rejects foreign origins and ignores honeypots before persisting", async () => {
    vi.stubEnv("SMTP_USER", "smtp@example.test");
    vi.stubEnv("SMTP_PASS", "smtp-test-only");
    await query("UPDATE activities SET attributes = $1 WHERE id = $2", [{ reservable: true, booking_email: "venue@example.test" }, 2]);
    const { POST } = await import("@/app/api/bookings/route");
    const post = (body: object, origin = "https://taoleia.test") => POST(new Request("https://taoleia.test/api/bookings", {
      method: "POST",
      headers: { origin, host: "taoleia.test", "x-forwarded-for": "192.0.2.15", "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }));
    const input = bookingInput(2, "Test endpoint");
    expect((await post(input, "https://foreign.test")).status).toBe(403);
    expect((await post(input, "http://taoleia.test")).status).toBe(403);
    expect((await post({ ...input, consent: false })).status).toBe(400);
    expect((await post({ ...input, website: "spam" })).status).toBe(201);
    expect(sendMail).not.toHaveBeenCalled();
    expect((await post({ ...input, activityId: 3 })).status).toBe(404);
    const created = await post(input);
    expect(created.status).toBe(201);
    expect(await created.json()).toEqual({ ok: true, emailDelivered: true });
    expect(sendMail).toHaveBeenCalledTimes(2);
    expect(sendMail).toHaveBeenCalledWith(expect.objectContaining({ to: "venue@example.test", subject: expect.stringContaining("Nuova richiesta") }));
    expect(sendMail).toHaveBeenCalledWith(expect.objectContaining({ text: expect.stringContaining("this is not a booking yet") }));
    expect((await post(input)).status).toBe(200);
    expect(sendMail).toHaveBeenCalledTimes(2);
  });
});
