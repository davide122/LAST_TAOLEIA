import { afterEach, expect, it, vi } from "vitest";
import { signBookingLink, verifyBookingLink } from "./token";

const expiry = 1_800_000_000;
const now = expiry * 1000 - 1;

afterEach(() => vi.unstubAllEnvs());

it("signs the id, action and expiry and rejects altered or expired links", () => {
  vi.stubEnv("BOOKING_LINK_SECRET", "test-booking-secret-32-characters");
  const token = signBookingLink(42, "declined", expiry);
  expect(verifyBookingLink(token, now)).toEqual({ id: 42, decision: "declined", expiry });
  expect(verifyBookingLink(token, now + 1)).toBeNull();
  for (const tampered of [
    token.replace("42", "43"), token.replace("declined", "confirmed"),
    token.replace(String(expiry), String(expiry + 1)), token.slice(0, -4) + "ABCD",
    token + "\n",
  ]) {
    expect(verifyBookingLink(tampered, now)).toBeNull();
  }
});

it("uses the existing session secret configuration when no booking secret is supplied", () => {
  const secret = "test-session-secret-32-characters";
  vi.stubEnv("BOOKING_LINK_SECRET", secret);
  const token = signBookingLink(1, "confirmed", expiry);
  vi.stubEnv("BOOKING_LINK_SECRET", undefined);
  vi.stubEnv("AUTH_SECRET", undefined);
  vi.stubEnv("JWT_SECRET", secret);
  expect(verifyBookingLink(token, now)?.decision).toBe("confirmed");
  vi.stubEnv("AUTH_SECRET", "different-test-secret-32-characters");
  expect(verifyBookingLink(token, now)).toBeNull();
});
