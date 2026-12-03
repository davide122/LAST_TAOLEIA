import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { authSecret } from "../env";
import type { BookingResponse } from "./input";

const TOKEN = /^([1-9]\d{0,9})\.(confirmed|declined)\.([1-9]\d{0,10})\.([a-zA-Z0-9_-]{43})$/;

function signature(payload: string) {
  const secret = process.env.BOOKING_LINK_SECRET || authSecret();
  return createHmac("sha256", secret).update(payload).digest();
}

export function signBookingLink(id: number, decision: BookingResponse["decision"], expiry: number) {
  const payload = `${id}.${decision}.${expiry}`;
  return `${payload}.${signature(payload).toString("base64url")}`;
}

export function verifyBookingLink(token: string, now = Date.now()) {
  const match = TOKEN.exec(token);
  if (!match || match[0] !== token) return null;
  const [, id, action, expiry, encoded] = match;
  if (Number(id) > 2147483647 || Number(expiry) * 1000 <= now) return null;
  try {
    const expected = signature(`${id}.${action}.${expiry}`);
    const received = Buffer.from(encoded, "base64url");
    if (received.length !== expected.length || !timingSafeEqual(received, expected) ||
        received.toString("base64url") !== encoded) return null;
    return { id: Number(id), decision: action as BookingResponse["decision"], expiry: Number(expiry) };
  } catch {
    return null;
  }
}
