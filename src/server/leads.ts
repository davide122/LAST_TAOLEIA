import "server-only";
import nodemailer from "nodemailer";
import { z } from "zod";
import { query, queryOne } from "./db";

/** A business asking to join Taoleia, from the public "Per le attività" page. */
export const LeadInput = z.object({
  businessName: z.string().trim().min(2).max(200),
  contactName: z.string().trim().min(2).max(200),
  email: z.email().max(254),
  phone: z.string().trim().max(50).optional().transform((v) => v || null),
  businessType: z.enum(["restaurant", "bar", "hotel", "tour", "shop", "wellness", "culture", "other"]),
  message: z.string().trim().max(2000).optional().transform((v) => v || null),
  language: z.string().max(5).optional(),
  consent: z.literal(true),
  // Honeypot: real people never fill it.
  website: z.string().max(0).optional(),
});
export type LeadInput = z.infer<typeof LeadInput>;

export async function saveLead(lead: LeadInput): Promise<number> {
  const row = await queryOne<{ id: number }>(
    `INSERT INTO partner_leads (business_name, contact_name, email, phone, business_type, message, language, consent_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, now()) RETURNING id`,
    [lead.businessName, lead.contactName, lead.email.toLowerCase(), lead.phone, lead.businessType, lead.message, lead.language ?? "it"],
  );
  return row!.id;
}

/** Tells the owner a new business wants in. Failure never loses the lead: it is already saved. */
export async function notifyNewLead(lead: LeadInput): Promise<boolean> {
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS;
  const to = process.env.LEADS_NOTIFY_EMAIL || process.env.SEED_ADMIN_EMAIL || user;
  if (!user || !pass || !to) return false;
  try {
    const transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST || "smtp.gmail.com",
      port: Number(process.env.SMTP_PORT) || 587,
      secure: Number(process.env.SMTP_PORT) === 465,
      auth: { user, pass },
    });
    const esc = (s: string | null) => (s ?? "").replace(/[<>&"]/g, (c) => `&#${c.charCodeAt(0)};`);
    await transporter.sendMail({
      from: `"Taoleia" <${user}>`,
      to,
      replyTo: lead.email,
      subject: `Nuova attività interessata: ${lead.businessName}`,
      text: `${lead.businessName} (${lead.businessType})\n${lead.contactName} · ${lead.email} · ${lead.phone ?? "-"}\n\n${lead.message ?? ""}`,
      html: `<p><strong>${esc(lead.businessName)}</strong> (${esc(lead.businessType)})</p>
<p>${esc(lead.contactName)} · ${esc(lead.email)} · ${esc(lead.phone) || "-"}</p>
<p style="white-space:pre-wrap">${esc(lead.message)}</p>`,
    });
    return true;
  } catch (err) {
    console.error("[leads] notification failed", err);
    return false;
  }
}

/** Live numbers for the business page. Read-only, tolerant of missing tables. */
export async function publicStats(): Promise<{ conversations: number; questions: number; cardsOpened: number; places: number; languages: number }> {
  const n = async (sql: string) => {
    try {
      return Number((await queryOne<{ n: string }>(sql))?.n ?? 0);
    } catch {
      return 0;
    }
  };
  const [conversations, questions, cardsOpened, places, languages] = await Promise.all([
    n(`SELECT count(*)::text AS n FROM conversations`),
    n(`SELECT count(*)::text AS n FROM conversation_messages WHERE role = 'user'`),
    n(`SELECT COALESCE(sum(jsonb_array_length(metadata->'cards')), 0)::text AS n FROM conversation_messages WHERE metadata ? 'cards'`),
    n(`SELECT count(*)::text AS n FROM activities`),
    n(`SELECT count(DISTINCT language)::text AS n FROM conversations`),
  ]);
  return { conversations, questions, cardsOpened, places, languages };
}

export async function listLeads() {
  return query<{
    id: number; business_name: string; contact_name: string; email: string; phone: string | null;
    business_type: string | null; message: string | null; status: string; created_at: string;
  }>(`SELECT id, business_name, contact_name, email, phone, business_type, message, status, created_at::text
        FROM partner_leads ORDER BY created_at DESC LIMIT 500`);
}
