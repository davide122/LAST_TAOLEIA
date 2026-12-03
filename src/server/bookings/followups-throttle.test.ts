import { beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("next/server", () => ({ after: () => { throw new Error("outside a request"); } }));

beforeAll(() => {
  process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
});

describe("booking follow-ups on traffic", () => {
  it("runs at most once per ten minutes across servers", async () => {
    const { query } = await import("../db");
    const followups = await import("./followups");
    await query("DELETE FROM app_settings WHERE key = 'booking_followups_last_run'");
    const lastRun = () => query<{ value: string }>("SELECT value #>> '{}' AS value FROM app_settings WHERE key = 'booking_followups_last_run'");

    followups.scheduleBookingFollowups();
    await vi.waitFor(async () => expect(await lastRun()).toHaveLength(1));
    const first = (await lastRun())[0]!.value;

    // Same server within a minute: skipped locally. Another server: the shared clock says not yet.
    followups.scheduleBookingFollowups();
    vi.resetModules();
    const otherServer = await import("./followups");
    otherServer.scheduleBookingFollowups();
    await new Promise((resolve) => setTimeout(resolve, 200));
    expect((await lastRun())[0]!.value).toBe(first);

    // Ten minutes later, the next request runs them again.
    await query("UPDATE app_settings SET value = to_jsonb((now() - interval '11 minutes')::text) WHERE key = 'booking_followups_last_run'");
    vi.resetModules();
    (await import("./followups")).scheduleBookingFollowups();
    await vi.waitFor(async () => expect((await lastRun())[0]!.value).not.toBe(first));
  });
});
