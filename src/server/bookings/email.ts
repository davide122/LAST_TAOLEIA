import "server-only";
import nodemailer from "nodemailer";
import { BOOKING, SPEECH_LOCALES } from "@/lib/i18n";
import { siteUrl } from "@/lib/site";
import type { Booking } from "./repository";

function transport() {
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS;
  if (!user || !pass) return null;
  const port = Number(process.env.SMTP_PORT) || 587;
  return { from: { name: "Taoleia", address: user }, client: nodemailer.createTransport({
    host: process.env.SMTP_HOST || "smtp.gmail.com", port, secure: port === 465,
    auth: { user, pass }, connectionTimeout: 5000, greetingTimeout: 5000, socketTimeout: 8000,
  }) };
}

async function send(to: string, subject: string, text: string) {
  const smtp = transport();
  if (!smtp) return false;
  try {
    const info = await smtp.client.sendMail({ from: smtp.from, to, subject, text });
    return info.accepted.length > 0;
  } catch {
    // SMTP errors can contain visitor addresses. Keep those out of application logs.
    console.warn("[bookings] SMTP delivery failed");
    return false;
  }
}

export function emailVisitor(booking: Booking, outcome: "pending" | "confirmed" | "declined") {
  const copy = BOOKING[booking.language];
  const date = new Intl.DateTimeFormat(SPEECH_LOCALES[booking.language], { dateStyle: "long", timeZone: "UTC" })
    .format(new Date(`${booking.booking_date}T00:00:00Z`));
  return send(booking.visitor_email, `Taoleia · ${booking.activity_name}`, [
    copy[outcome], "",
    booking.activity_name,
    `${copy.date} · ${date}`,
    `${copy.time} · ${booking.booking_time}`,
    `${copy.party} · ${booking.party_size}`,
  ].join("\n"));
}

export async function emailBookingReceived(booking: Booking, partnerEmail: string | null) {
  const [visitor, partner] = await Promise.all([
    emailVisitor(booking, "pending"),
    partnerEmail ? send(partnerEmail, `Taoleia · Nuova richiesta #${booking.id}`, [
      `Nuova richiesta per ${booking.activity_name}`,
      `${booking.booking_date} · ${booking.booking_time} · ${booking.party_size} persone`,
      "",
      `Apri l’area partner per consultarla e rispondere: ${siteUrl()}/partner#prenotazioni`,
    ].join("\n")) : false,
  ]);
  if (!partner) console.warn("[bookings] Partner notification unavailable", booking.id);
  if (!visitor) console.warn("[bookings] Visitor receipt unavailable", booking.id);
  return partner && visitor;
}
