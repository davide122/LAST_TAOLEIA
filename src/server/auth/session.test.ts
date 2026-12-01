import { beforeAll, describe, expect, it } from "vitest";
import { createSessionToken, verifySessionToken } from "./session";

beforeAll(() => {
  process.env.AUTH_SECRET = "test-secret-that-is-at-least-32-characters-long";
});

describe("admin session", () => {
  it("round-trips a valid token", async () => {
    const token = await createSessionToken({ userId: 7, email: "a@b.it" });
    expect(await verifySessionToken(token)).toEqual({ userId: 7, email: "a@b.it" });
  });
  it("rejects tampered and missing tokens", async () => {
    const token = await createSessionToken({ userId: 7, email: "a@b.it" });
    expect(await verifySessionToken(token.slice(0, -2) + "xx")).toBeNull();
    expect(await verifySessionToken(undefined)).toBeNull();
  });
  it("rejects tokens signed with another secret", async () => {
    const token = await createSessionToken({ userId: 7, email: "a@b.it" });
    process.env.AUTH_SECRET = "another-secret-that-is-at-least-32-characters";
    expect(await verifySessionToken(token)).toBeNull();
  });
});
