import "server-only";
import nodemailer from "nodemailer";
import { query, queryOne } from "./db";
import { siteUrl } from "@/lib/site";
import type { Lang } from "@/lib/i18n";

/**
 * Double opt-in newsletter on the existing `emailnova` table:
 * subscribe → email with a one-time link → the visitor confirms with a button.
 * Confirmation needs a click, not just a GET, so link scanners in mail
 * clients cannot confirm on the visitor's behalf.
 */

export async function requestSubscription(email: string, lang: Lang): Promise<"sent" | "already"> {
  const existing = await queryOne<{ is_verified: boolean | null }>(
    `SELECT is_verified FROM emailnova WHERE lower(email) = $1 LIMIT 1`,
    [email],
  );
  if (existing?.is_verified) return "already";

  const token = crypto.randomUUID();
  if (existing) {
    await query(`UPDATE emailnova SET token = $2, language = $3 WHERE lower(email) = $1`, [email, token, lang]);
  } else {
    await query(`INSERT INTO emailnova (email, token, is_verified, language) VALUES ($1, $2, false, $3)`, [email, token, lang]);
  }
  await sendConfirmation(email, token, lang);
  return "sent";
}

export async function confirmSubscription(token: string): Promise<string | null> {
  if (!/^[0-9a-f-]{36}$/i.test(token)) return null;
  const row = await queryOne<{ email: string }>(
    `UPDATE emailnova SET is_verified = true, token = NULL, registered_at = COALESCE(registered_at, now())
      WHERE token = $1 RETURNING email`,
    [token],
  );
  return row?.email ?? null;
}

const MAIL: Record<Lang, { subject: string; title: string; body: string; button: string; ignore: string }> = {
  it: { subject: "Conferma la tua iscrizione a Taoleia", title: "Ci sei quasi", body: "Conferma la tua email per ricevere eventi, novità e consigli su Taormina.", button: "Conferma iscrizione", ignore: "Se non ti sei iscritto tu, ignora questa email." },
  en: { subject: "Confirm your Taoleia subscription", title: "Almost there", body: "Confirm your email to receive events, news and tips about Taormina.", button: "Confirm subscription", ignore: "If you didn't sign up, just ignore this email." },
  fr: { subject: "Confirme ton inscription à Taoleia", title: "Presque fini", body: "Confirme ton email pour recevoir événements, nouveautés et conseils sur Taormina.", button: "Confirmer l'inscription", ignore: "Si tu ne t'es pas inscrit, ignore cet email." },
  es: { subject: "Confirma tu suscripción a Taoleia", title: "Ya casi está", body: "Confirma tu email para recibir eventos, novedades y consejos sobre Taormina.", button: "Confirmar suscripción", ignore: "Si no te has suscrito, ignora este email." },
  de: { subject: "Bestätige dein Taoleia-Abo", title: "Fast geschafft", body: "Bestätige deine E-Mail, um Events, Neuigkeiten und Tipps zu Taormina zu erhalten.", button: "Abo bestätigen", ignore: "Falls du dich nicht angemeldet hast, ignoriere diese E-Mail." },
};

async function sendConfirmation(email: string, token: string, lang: Lang) {
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS;
  if (!user || !pass) throw new Error("SMTP is not configured (SMTP_USER / SMTP_PASS)");

  const transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST || "smtp.gmail.com",
    port: Number(process.env.SMTP_PORT) || 587,
    secure: Number(process.env.SMTP_PORT) === 465,
    auth: { user, pass },
  });

  const t = MAIL[lang];
  const link = `${siteUrl()}/newsletter?token=${encodeURIComponent(token)}&lang=${lang}`;
  await transporter.sendMail({
    from: `"Taoleia" <${user}>`,
    to: email,
    subject: t.subject,
    text: `${t.title}\n\n${t.body}\n\n${link}\n\n${t.ignore}`,
    html: `<div style="background:#f5efe0;padding:40px 16px;font-family:Helvetica,Arial,sans-serif;color:#082c33;text-align:center">
  <div style="max-width:480px;margin:0 auto;background:#fff;border-radius:20px;padding:32px">
    <p style="font-family:Georgia,serif;font-size:28px;margin:0 0 8px">Taoleia</p>
    <h1 style="font-size:20px;margin:0 0 12px">${t.title}</h1>
    <p style="font-size:15px;line-height:1.5;margin:0 0 24px">${t.body}</p>
    <a href="${link}" style="display:inline-block;background:#e3742e;color:#fff;text-decoration:none;padding:12px 24px;border-radius:999px;font-weight:600">${t.button}</a>
    <p style="font-size:12px;color:#1e4e68;opacity:.7;margin:24px 0 0">${t.ignore}</p>
  </div>
</div>`,
  });
}
