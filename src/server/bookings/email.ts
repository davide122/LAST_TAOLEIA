import "server-only";
import { smtpTransport } from "../mail";
import { venueEmail, visitorEmail, type VisitorOutcome } from "./email-template";
import type { BookingForEmail } from "./repository";

async function send(to: string, render: () => { subject: string; text: string; html: string }) {
  try {
    const smtp = smtpTransport();
    if (!smtp) return false;
    const info = await smtp.client.sendMail({ from: smtp.from, to, ...render() });
    return info.accepted.length > 0;
  } catch {
    // SMTP errors can contain visitor addresses. Keep those out of application logs.
    console.warn("[bookings] Email delivery failed");
    return false;
  }
}

export function emailVisitor(booking: BookingForEmail, outcome: VisitorOutcome) {
  return send(booking.visitor_email, () => visitorEmail(booking, outcome));
}

export function emailVenue(booking: BookingForEmail, partnerEmail: string, reminder = false) {
  return send(partnerEmail, () => venueEmail(booking, reminder));
}

export async function emailBookingReceived(booking: BookingForEmail, partnerEmail: string | null) {
  const [visitor, partner] = await Promise.all([
    emailVisitor(booking, "pending"),
    partnerEmail ? emailVenue(booking, partnerEmail) : false,
  ]);
  if (!partner) console.warn("[bookings] Partner notification unavailable");
  if (!visitor) console.warn("[bookings] Visitor receipt unavailable");
  return partner && visitor;
}
