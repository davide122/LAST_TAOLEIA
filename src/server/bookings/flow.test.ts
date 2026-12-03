import { renderToStaticMarkup } from "react-dom/server";
import { afterAll, beforeAll, beforeEach, expect, it, vi } from "vitest";
import { decideAdminBookingAction } from "@/app/(site)/admin/(panel)/bookings/actions";
import { decideBookingAction } from "@/app/(site)/partner/actions";
import BookingLinkPage from "@/app/(site)/prenotazioni/[token]/page";
import * as answerRoute from "@/app/(site)/prenotazioni/[token]/rispondi/route";
import { GET as followupCron } from "@/app/api/cron/booking-followups/route";
import { initialState } from "@/features/admin/action-state";
import { LANGUAGES } from "@/lib/i18n";
import { createPartnerToken, createSessionToken } from "../auth/session";
import { query, queryOne } from "../db";
import { dateInRome } from "../sponsorship/dates";
import { venueEmail, visitorEmail } from "./email-template";
import { runBookingFollowups } from "./followups";
import { BookingFilters, BookingInput } from "./input";
import { createBooking, listAdminBookings } from "./repository";
import { signBookingLink, verifyBookingLink } from "./token";

const { sendMail, cookies } = vi.hoisted(() => ({
  sendMail: vi.fn().mockResolvedValue({ accepted: ["demo@example.test"] }),
  cookies: new Map<string, { value: string }>(),
}));
vi.mock("next/headers", () => ({ cookies: async () => cookies }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("nodemailer", () => ({ default: { createTransport: () => ({ sendMail }) } }));

beforeAll(async () => {
  vi.stubEnv("SMTP_USER", "smtp@example.test");
  vi.stubEnv("SMTP_PASS", "smtp-test-only");
  vi.stubEnv("AUTH_SECRET", "test-session-secret-with-more-than-32-characters");
  vi.stubEnv("BOOKING_LINK_SECRET", "test-booking-secret-with-more-than-32-characters");
  vi.stubEnv("NEXT_PUBLIC_BASE_URL", "https://taoleia.test");
  await query(`UPDATE activities SET phone_number = '+39 0942 000000', address = 'Via delle Rose 1',
      google_maps_url = NULL, latitude = 37.85, longitude = 15.29, attributes = $1 WHERE id = 1`,
    [{ reservable: true, booking_email: "venue@example.test" }]);
});
beforeEach(() => sendMail.mockClear());
afterAll(() => vi.unstubAllEnvs());

async function makeBooking(date = dateInRome(new Date(Date.now() + 2 * 86_400_000))) {
  const result = await createBooking(BookingInput.parse({
    activityId: 1, visitorName: "Ada <Demo>", email: "ada@example.test", phone: "+39 333 0000000",
    date, time: "19:30", partySize: 2, language: "en", notes: "Tavolo <esterno>\nGrazie", consent: true,
  }));
  if (result.status !== "created") throw new Error(`Booking fixture was rejected: ${result.status}`);
  return result.booking;
}

function viewLink(token: string) {
  return BookingLinkPage({ params: Promise.resolve({ token }), searchParams: Promise.resolve({}) })
    .then(renderToStaticMarkup);
}

function postLink(token: string, values: Record<string, string> = {}, origin = "https://taoleia.test") {
  return answerRoute.POST(new Request(`https://taoleia.test/prenotazioni/${token}/rispondi`, {
    method: "POST", headers: { origin, host: "taoleia.test" }, body: new URLSearchParams(values),
  }), { params: Promise.resolve({ token }) });
}

it("reads the email link on GET and applies exactly one validated, token-bound decision on POST", async () => {
  const booking = await makeBooking();
  const confirm = signBookingLink(booking.id, "confirmed", booking.link_expiry);
  const decline = signBookingLink(booking.id, "declined", booking.link_expiry);
  expect(await viewLink(confirm)).toContain('method="post"');
  expect(await viewLink(decline)).toContain('name="alternativeTime"');
  expect(answerRoute).not.toHaveProperty("GET");
  expect(await queryOne("SELECT status FROM bookings WHERE id = $1", [booking.id])).toEqual({ status: "pending" });
  expect(sendMail).not.toHaveBeenCalled();

  expect((await postLink(decline, {}, "https://elsewhere.test")).status).toBe(403);
  expect((await postLink(decline.replace("declined", "confirmed"))).status).toBe(404);
  expect((await postLink(decline, { message: "x".repeat(301) })).headers.get("location")).toContain("?esito=dati");
  expect(await queryOne("SELECT status FROM bookings WHERE id = $1", [booking.id])).toEqual({ status: "pending" });
  const result = await postLink(decline, { decision: "confirmed", message: "Could you come later?", alternativeTime: "20:30" });
  expect(result.status).toBe(303);
  expect(result.headers.get("Referrer-Policy")).toBe("strict-origin");
  expect(await viewLink(confirm)).toContain("Rifiutata");
  expect((await postLink(confirm)).status).toBe(303);
  expect(sendMail).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
    to: "ada@example.test", text: expect.stringContaining("Could you come later?"),
    html: expect.stringContaining("20:30"),
  }));
  expect(await queryOne("SELECT status, decided_via, decline_message, alternative_time::text FROM bookings WHERE id = $1", [booking.id]))
    .toEqual({ status: "declined", decided_via: "email", decline_message: "Could you come later?", alternative_time: "20:30:00" });
  expect(await query("SELECT actor_name, subject_key, changes FROM admin_audit_log WHERE entity = 'booking' AND entity_id = $1", [booking.id]))
    .toEqual([{ actor_name: "Titolare del link", subject_key: "email", changes: { status: { before: "pending", after: "declined" } } }]);
});

it("shares the decision and single audit record across the partner area, staff and email", async () => {
  const partnerBooking = await makeBooking();
  const staffBooking = await makeBooking();
  const [partner] = await query<{ id: number }>(
    `INSERT INTO partner_users(activity_id, name, email, password_hash, must_change_password)
     VALUES (1, 'Partner Demo', 'partner@example.test', 'unused', false) RETURNING id`,
  );
  const [staff] = await query<{ id: number }>(
    `INSERT INTO users(name, email, password, role)
     VALUES ('Staff Demo', 'staff@example.test', 'unused', 'editor') RETURNING id`,
  );
  cookies.set("taoleia_partner", { value: await createPartnerToken({
    userId: partner.id, activityId: 1, version: 0, mustChangePassword: false,
  }) });
  cookies.set("taoleia_admin", { value: await createSessionToken({ userId: staff.id, email: "staff@example.test" }) });

  const submitted = new FormData();
  submitted.set("decision", "confirmed");
  expect(await decideBookingAction(partnerBooking.id, initialState, submitted)).toMatchObject({ ok: true });
  const competingLink = signBookingLink(staffBooking.id, "declined", staffBooking.link_expiry);
  const [backoffice, email] = await Promise.all([
    decideAdminBookingAction(staffBooking.id, "confirmed"), postLink(competingLink),
  ]);
  expect(email.status).toBe(303);
  expect(await viewLink(competingLink)).toContain(backoffice.ok ? "Confermata" : "Rifiutata");
  expect(sendMail).toHaveBeenCalledTimes(2);
  const rows = await listAdminBookings(BookingFilters.parse({}));
  expect(rows.find(({ id }) => id === partnerBooking.id)).toMatchObject({
    status: "confirmed", decided_by: "Partner Demo", decided_via: "partner",
  });
  expect(rows.find(({ id }) => id === staffBooking.id)).toMatchObject(backoffice.ok
    ? { status: "confirmed", decided_by: "Staff Demo", decided_via: "backoffice" }
    : { status: "declined", decided_by: "Titolare del link", decided_via: "email" });
  expect(await query("SELECT entity_id FROM admin_audit_log WHERE entity = 'booking' AND entity_id = ANY($1::int[]) ORDER BY entity_id",
    [[partnerBooking.id, staffBooking.id]])).toEqual([{ entity_id: partnerBooking.id }, { entity_id: staffBooking.id }]);

  const editorBooking = await makeBooking();
  expect(await decideAdminBookingAction(editorBooking.id, "declined")).toMatchObject({ ok: true });
  expect(await queryOne("SELECT actor_name, actor_role, subject_key FROM admin_audit_log WHERE entity = 'booking' AND entity_id = $1", [editorBooking.id]))
    .toEqual({ actor_name: "Staff Demo", actor_role: "editor", subject_key: "backoffice" });
});

it("renders multipart email copy with escaped content and links for each supported language", async () => {
  const booking = await makeBooking();
  const venue = venueEmail(booking);
  expect(venue.html).toContain("Ada &lt;Demo&gt;");
  expect(venue.html).toContain("Tavolo &lt;esterno&gt;<br>Grazie");
  expect(venue.text).toContain("Lingua del visitatore: Inglese");
  for (const decision of ["confirmed", "declined"] as const) {
    const token = venue.text.match(new RegExp(`/prenotazioni/([^\\s]+\\.${decision}\\.[^\\s]+)`))?.[1];
    if (!token) throw new Error("Missing booking link");
    expect(verifyBookingLink(token)).toEqual({ id: booking.id, decision, expiry: booking.link_expiry });
  }
  expect(booking.link_expiry).toBeLessThan(Date.now() / 1000 + 3 * 86_400);
  const later = await makeBooking(dateInRome(new Date(Date.now() + 15 * 86_400_000)));
  expect(later.link_expiry).toBe(Math.floor(Date.parse(later.created_at) / 1000) + 7 * 86_400);
  for (const language of LANGUAGES) {
    const localized = { ...booking, language, decline_message: "Alternative <demo>", alternative_time: "21:00" };
    expect(visitorEmail(localized, "pending").html).toContain(`lang="${language}"`);
    expect(visitorEmail(localized, "confirmed").text).toContain("https://www.google.com/maps/");
    expect(visitorEmail(localized, "confirmed").html).toContain("Via delle Rose 1");
    expect(visitorEmail(localized, "declined").html).toContain("Alternative &lt;demo&gt;");
    expect(visitorEmail(localized, "declined").text).toContain("+39 0942 000000");
    expect(visitorEmail(localized, "waiting").text).toContain(`?place=1&lang=${language}`);
  }
});

it("claims each follow-up once, uses the earlier warning deadline and expires old pending bookings", async () => {
  const asOf = new Date("2026-03-29T22:30:00Z"); // 00:30 on March 30 in Rome, after the DST switch
  const fixture = async (label: string, date: string, time: string, age: number, status = "pending") => {
    await query(`INSERT INTO bookings(activity_id, visitor_name, visitor_email, booking_date, booking_time,
                        party_size, language, status, consent_at, created_at)
                 VALUES (1, $1, $2, $3, $4, 2, 'en', $5, $6, $6)`,
      [label, `${label}@example.test`, date, time, status, new Date(asOf.getTime() - age * 3600_000)]);
  };
  await fixture("recent", "2026-04-04", "19:00", 2);
  await fixture("three-hours", "2026-04-04", "18:00", 3);
  await fixture("twelve-hours", "2026-04-04", "17:00", 12);
  await fixture("soon", "2026-03-30", "20:00", 2);
  await fixture("passed", "2026-03-29", "21:00", 16);
  await fixture("answered", "2026-03-31", "09:00", 16, "confirmed");
  const [first, overlapping] = await Promise.all([runBookingFollowups(asOf), runBookingFollowups(asOf)]);
  expect(first.venueReminded + overlapping.venueReminded).toBe(2);
  expect(first.visitorWarned + overlapping.visitorWarned).toBe(2);
  expect(first.expired + overlapping.expired).toBe(1);
  expect(sendMail).toHaveBeenCalledTimes(4);
  expect(sendMail.mock.calls.map(([mail]) => mail.to).sort())
    .toEqual(["soon@example.test", "twelve-hours@example.test", "venue@example.test", "venue@example.test"]);
  expect(await runBookingFollowups(asOf)).toEqual({ venueReminded: 0, visitorWarned: 0, expired: 0, failed: 0, mailConfigured: true });
  expect(await queryOne("SELECT status, venue_reminded_at, visitor_warned_at FROM bookings WHERE visitor_name = 'passed'"))
    .toEqual({ status: "expired", venue_reminded_at: null, visitor_warned_at: null });

  vi.stubEnv("CRON_SECRET", "test-cron-secret-for-bookings");
  expect((await followupCron(new Request("https://taoleia.test/api/cron/booking-followups"))).status).toBe(401);
  const cron = await followupCron(new Request("https://taoleia.test/api/cron/booking-followups", {
    headers: { authorization: "Bearer test-cron-secret-for-bookings" },
  }));
  expect(cron.status).toBe(200);
  expect(await cron.json()).toMatchObject({ failed: 0, mailConfigured: true });
});
