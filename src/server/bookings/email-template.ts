import "server-only";
import { BOOKING, SPEECH_LOCALES, type Lang } from "@/lib/i18n";
import { siteUrl } from "@/lib/site";
import type { BookingForEmail } from "./repository";
import { signBookingLink } from "./token";

const visitorCopy = {
  it: {
    pending: "Richiesta ricevuta", confirmed: "Prenotazione confermata", declined: "Richiesta non accettata",
    waiting: "La struttura non ha ancora risposto",
    waitingBody: "La tua richiesta è ancora in attesa. Per verificare la disponibilità, puoi contattare direttamente la struttura.",
    address: "Indirizzo", phone: "Telefono della struttura", message: "Messaggio della struttura",
    alternative: "Orario alternativo proposto", maps: "Apri Google Maps", card: "Apri la scheda della struttura",
  },
  en: {
    pending: "Request received", confirmed: "Booking confirmed", declined: "Request declined",
    waiting: "The venue hasn’t replied yet",
    waitingBody: "Your request is still pending. You can contact the venue directly to check availability.",
    address: "Address", phone: "Venue phone", message: "Message from the venue",
    alternative: "Suggested alternative time", maps: "Open Google Maps", card: "View the venue card",
  },
  fr: {
    pending: "Demande reçue", confirmed: "Réservation confirmée", declined: "Demande refusée",
    waiting: "L’établissement n’a pas encore répondu",
    waitingBody: "Ta demande est toujours en attente. Tu peux contacter directement l’établissement pour vérifier ses disponibilités.",
    address: "Adresse", phone: "Téléphone de l’établissement", message: "Message de l’établissement",
    alternative: "Autre horaire proposé", maps: "Ouvrir Google Maps", card: "Voir la fiche de l’établissement",
  },
  es: {
    pending: "Solicitud recibida", confirmed: "Reserva confirmada", declined: "Solicitud rechazada",
    waiting: "El establecimiento aún no ha respondido",
    waitingBody: "Tu solicitud sigue pendiente. Puedes contactar directamente con el establecimiento para consultar la disponibilidad.",
    address: "Dirección", phone: "Teléfono del establecimiento", message: "Mensaje del establecimiento",
    alternative: "Hora alternativa propuesta", maps: "Abrir Google Maps", card: "Ver la ficha del establecimiento",
  },
  de: {
    pending: "Anfrage eingegangen", confirmed: "Reservierung bestätigt", declined: "Anfrage abgelehnt",
    waiting: "Der Betrieb hat noch nicht geantwortet",
    waitingBody: "Deine Anfrage ist noch offen. Du kannst direkt beim Betrieb nachfragen, ob noch Plätze frei sind.",
    address: "Adresse", phone: "Telefon des Betriebs", message: "Nachricht des Betriebs",
    alternative: "Vorgeschlagene alternative Uhrzeit", maps: "Google Maps öffnen", card: "Eintrag des Betriebs öffnen",
  },
} satisfies Record<Lang, Record<string, string>>;

const languageInItalian: Record<Lang, string> = { it: "Italiano", en: "Inglese", fr: "Francese", es: "Spagnolo", de: "Tedesco" };
export type VisitorOutcome = "pending" | "confirmed" | "declined" | "waiting";
type Email = { subject: string; text: string; html: string };
type Row = [label: string, value: string];
type EmailLink = { label: string; href: string; button?: "primary" | "secondary" };

const escapeHtml = (value: string) => value.replace(/[&<>"']/g, (char) =>
  ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]!);

function summary(booking: BookingForEmail, lang: Lang): Row[] {
  const copy = BOOKING[lang];
  const date = new Intl.DateTimeFormat(SPEECH_LOCALES[lang], { dateStyle: "long", timeZone: "UTC" })
    .format(new Date(`${booking.booking_date}T00:00:00Z`));
  return [[copy.date, date], [copy.time, booking.booking_time], [copy.party, String(booking.party_size)]];
}

function renderLink({ label, href, button }: EmailLink) {
  const safeLabel = escapeHtml(label);
  const safeHref = escapeHtml(href);
  if (!button) return `<p style="margin:16px 0 0"><a href="${safeHref}" style="color:#174c55;text-decoration:underline">${safeLabel}</a></p>`;
  const color = button === "primary" ? "#174c55" : "#7f372a";
  return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:12px 0 0"><tr><td bgcolor="${color}" style="border-radius:8px"><a href="${safeHref}" style="display:inline-block;border:1px solid ${color};border-radius:8px;padding:13px 20px;color:#ffffff;font-weight:bold;text-decoration:none">${safeLabel}</a></td></tr></table>`;
}

function renderEmail(lang: Lang, title: string, place: string, intro: string, rows: Row[], links: EmailLink[]): Email {
  const subject = `Taoleia · ${title} · ${place}`;
  const text = [title, place, intro, "", ...rows.map(([label, value]) => `${label}: ${value}`), "",
    ...links.map(({ label, href }) => `${label}: ${href}`)].join("\n").trimEnd();
  const details = rows.map(([label, value]) =>
    `<tr><th scope="row" align="left" valign="top" style="padding:9px 10px 9px 14px;border-bottom:1px solid #e8dfd1;color:#34535a;font-size:13px;width:35%">${escapeHtml(label)}</th><td valign="top" style="padding:9px 14px 9px 0;border-bottom:1px solid #e8dfd1;overflow-wrap:anywhere;word-break:break-word">${escapeHtml(value).replace(/\r?\n/g, "<br>")}</td></tr>`).join("\n");
  const html = `<!doctype html>
<html lang="${lang}">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${escapeHtml(title)}</title></head>
<body style="margin:0;padding:0;background:#f2eade;color:#082c33;font-family:Arial,sans-serif;font-size:15px;line-height:1.55">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#f2eade">
<tr><td align="center" style="padding:24px 12px">
<!--[if mso]><table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0"><tr><td><![endif]-->
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#fffdf8" style="max-width:600px;border-radius:12px">
<tr><td bgcolor="#082c33" style="padding:18px 24px;color:#fffdf8;font-family:Georgia,serif;font-size:25px;border-radius:12px 12px 0 0">Taoleia</td></tr>
<tr><td style="padding:24px">
<h1 style="margin:0 0 6px;font-family:Georgia,serif;font-size:28px;line-height:1.2;color:#082c33">${escapeHtml(title)}</h1>
<p style="margin:0 0 14px;font-weight:bold;color:#7f372a">${escapeHtml(place)}</p>
<p style="margin:0 0 20px">${escapeHtml(intro)}</p>
<table width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#f8f2e8;border-radius:8px">
${details}
</table>
${links.map(renderLink).join("\n")}
</td></tr>
</table>
<!--[if mso]></td></tr></table><![endif]-->
</td></tr>
</table>
</body></html>`;
  return { subject, text, html };
}

export function venueEmail(booking: BookingForEmail, reminder = false): Email {
  const title = reminder ? "Richiesta ancora in attesa" : "Nuova richiesta di prenotazione";
  const intro = reminder
    ? "Il visitatore è ancora in attesa. Scegli una risposta per aggiornare la richiesta e avvisarlo via email."
    : "Una persona ha chiesto di prenotare tramite Taoleia. Scegli una risposta per avvisarla via email.";
  const rows: Row[] = [["Richiesta", `#${booking.id}`], ...summary(booking, "it"),
    ["Nome e cognome", booking.visitor_name], ["Email", booking.visitor_email]];
  if (booking.visitor_phone) rows.push(["Telefono", booking.visitor_phone]);
  rows.push(["Lingua del visitatore", languageInItalian[booking.language]]);
  if (booking.notes) rows.push(["Note", booking.notes]);

  const base = siteUrl();
  const links: EmailLink[] = [
    { label: "Conferma", href: `${base}/prenotazioni/${signBookingLink(booking.id, "confirmed", booking.link_expiry)}`, button: "primary" },
    { label: "Non disponibile", href: `${base}/prenotazioni/${signBookingLink(booking.id, "declined", booking.link_expiry)}`, button: "secondary" },
    { label: "Apri l’area partner", href: `${base}/partner#prenotazioni` },
  ];
  return renderEmail("it", title, booking.activity_name, intro, rows, links);
}

function mapsLink(booking: BookingForEmail) {
  if (booking.maps_url && URL.canParse(booking.maps_url)) {
    const url = new URL(booking.maps_url);
    if (["https:", "http:"].includes(url.protocol)) return url.href;
  }
  if (booking.latitude !== null && booking.longitude !== null) {
    const coords = encodeURIComponent(`${booking.latitude},${booking.longitude}`);
    return `https://www.google.com/maps/search/?api=1&query=${coords}`;
  }
  return null;
}

export function visitorEmail(booking: BookingForEmail, outcome: VisitorOutcome): Email {
  const lang = booking.language;
  const copy = visitorCopy[lang];
  const rows = summary(booking, lang);
  const links: EmailLink[] = [];
  if (outcome === "confirmed") {
    if (booking.venue_address) rows.push([copy.address, booking.venue_address]);
    const maps = mapsLink(booking);
    if (maps) links.push({ label: copy.maps, href: maps, button: "primary" });
  }
  if (outcome === "declined") {
    if (booking.decline_message) rows.push([copy.message, booking.decline_message]);
    if (booking.alternative_time) rows.push([copy.alternative, booking.alternative_time]);
  }
  // The venue phone is always there: a request is not a booking, the visitor may need to call.
  {
    if (booking.venue_phone) {
      rows.push([copy.phone, booking.venue_phone]);
      const number = booking.venue_phone.replace(/[^+\d]/g, "");
      if (/^\+?\d+$/.test(number)) links.push({ label: copy.phone, href: `tel:${number}` });
    }
  }
  if (outcome === "waiting") links.push({
    label: copy.card, href: `${siteUrl()}/?place=${booking.activity_id}&lang=${lang}`, button: "primary",
  });
  const intro = outcome === "waiting" ? copy.waitingBody : BOOKING[lang][outcome];
  return renderEmail(lang, copy[outcome], booking.visitor_activity_name, intro, rows, links);
}
