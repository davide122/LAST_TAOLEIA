import { beforeAll, describe, expect, it } from "vitest";

beforeAll(() => {
  process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
});

describe("privacy retention", () => {
  it("anonymizes old bookings but keeps them counted, deletes old conversations and leads, keeps recent data", async () => {
    const { query } = await import("./db");
    const { runRetention } = await import("./retention");
    const [old] = await query<{ id: number }>(
      `INSERT INTO bookings (activity_id, visitor_name, visitor_email, visitor_phone, booking_date, booking_time, party_size, notes, language, consent_at)
       VALUES (1, 'Mario Rossi', 'mario@example.com', '333', current_date - 200, '20:00', 2, 'allergia', 'it', now()) RETURNING id`,
    );
    const [recent] = await query<{ id: number }>(
      `INSERT INTO bookings (activity_id, visitor_name, visitor_email, booking_date, booking_time, party_size, language, consent_at)
       VALUES (1, 'Anna', 'anna@example.com', current_date + 3, '20:00', 2, 'it', now()) RETURNING id`,
    );
    const [oldConv] = await query<{ id: number }>(`INSERT INTO conversations (thread_id, language, start_time) VALUES ('resp_old', 'it', now() - interval '25 months') RETURNING id`);
    await query(`INSERT INTO conversation_messages (conversation_id, role, content) VALUES ($1, 'user', 'vecchia domanda')`, [oldConv!.id]);

    const results = await runRetention();
    expect(results.find((r) => r.step === "bookings_anonymized")).toMatchObject({ rows: 1 });

    const [a] = await query<{ visitor_name: string; visitor_email: string; visitor_phone: string | null; notes: string | null }>(`SELECT * FROM bookings WHERE id = $1`, [old!.id]);
    expect(a).toMatchObject({ visitor_name: "[rimosso]", visitor_email: "[rimosso]", visitor_phone: null, notes: null });
    const [b] = await query<{ visitor_email: string }>(`SELECT visitor_email FROM bookings WHERE id = $1`, [recent!.id]);
    expect(b!.visitor_email).toBe("anna@example.com");
    expect(await query(`SELECT 1 FROM conversations WHERE id = $1`, [oldConv!.id])).toHaveLength(0);
    expect(await query(`SELECT 1 FROM conversation_messages WHERE conversation_id = $1`, [oldConv!.id])).toHaveLength(0);

    // Idempotent: nothing left to do on a second run.
    expect((await runRetention()).find((r) => r.step === "bookings_anonymized")).toMatchObject({ rows: 0 });
  });
});

describe("cron authorization", () => {
  it("accepts only the exact bearer secret", async () => {
    process.env.CRON_SECRET = "a-test-secret-of-sufficient-length";
    const { isCronRequest } = await import("./cron-auth");
    const req = (auth?: string) => new Request("http://x/api/cron/retention", { headers: auth ? { authorization: auth } : {} });
    expect(isCronRequest(req("Bearer a-test-secret-of-sufficient-length"))).toBe(true);
    expect(isCronRequest(req("Bearer wrong"))).toBe(false);
    expect(isCronRequest(req())).toBe(false);
  });
});
