import "server-only";
import { z } from "zod";
import { auditedTransaction, type AuditActor } from "../admin/audit";
import { query, queryOne, transaction, type Tx } from "../db";
import { dateInRome } from "../sponsorship/dates";

export const OutreachStatus = z.enum(["new", "ready", "sent", "replied", "interested", "declined", "unsubscribed", "bounced"]);
export type OutreachStatus = z.infer<typeof OutreachStatus>;

const optional = (max: number) => z.string().trim().max(max).transform((value) => value || null);
export const OutreachEmail = z.string().trim().toLowerCase().pipe(z.union([z.literal(""), z.email().max(254)]))
  .transform((value) => value || null);
export const ContactFields = z.object({
  business_name: z.string().trim().min(1).max(200),
  category: optional(150),
  zone: optional(150),
  address: optional(350),
  reason: optional(1000),
  plan: optional(200),
  email: OutreachEmail,
  contact_name: optional(200),
  phone: optional(100),
  website: z.string().trim().max(500).refine((value) => !value || z.url({ protocol: /^https?$/ }).safeParse(value).success)
    .transform((value) => value || null),
  consent_evidence: optional(1000),
  public_email: z.literal("on").optional().transform((value) => value === "on"),
  notes: optional(4000),
});
export const MailDraft = z.object({
  subject: z.string().trim().min(1).max(160).regex(/^[^\r\n]+$/),
  body: z.string().trim().min(1).max(4000),
});

export type OutreachContact = z.infer<typeof ContactFields> & {
  id: number;
  status: OutreachStatus;
  subject: string | null;
  body: string | null;
  generated_at: string | null;
  sent_at: string | null;
  last_error: string | null;
  unsubscribe_token: string;
  send_claimed_at: string | null;
  updated_at: string;
};

export const contactProjection = `id, business_name, category, zone, address, reason, plan, email, contact_name,
  phone, website, status, subject, body, generated_at::text, sent_at::text, last_error, unsubscribe_token,
  notes, consent_evidence, public_email, send_claimed_at::text, updated_at::text`;

export function getContact(id: number) {
  return queryOne<OutreachContact>(`SELECT ${contactProjection} FROM outreach_contacts WHERE id = $1`, [id]);
}

export const OutreachFilter = z.object({
  status: OutreachStatus.optional().catch(undefined),
  category: z.string().trim().max(150).catch(""),
});

export const skipReason = `CASE
  WHEN c.sent_at IS NOT NULL OR c.status = 'sent' THEN 'Email già inviata.'
  WHEN c.status IN ('unsubscribed', 'bounced') OR EXISTS (
    SELECT 1 FROM outreach_suppressions s WHERE s.email = c.email
  ) THEN 'Recapito escluso dagli invii.'
  WHEN c.send_claimed_at IS NOT NULL THEN 'Invio in corso o esito da verificare.'
  WHEN c.status <> 'ready' OR c.generated_at IS NULL OR nullif(btrim(c.subject), '') IS NULL
    OR nullif(btrim(c.body), '') IS NULL THEN 'Serve una bozza approvata.'
  WHEN c.email IS NULL THEN 'Manca l’indirizzo email.'
  WHEN nullif(btrim(c.consent_evidence), '') IS NULL THEN 'Manca il riferimento al consenso.'
END`;

export function listContacts({ status, category }: z.infer<typeof OutreachFilter>) {
  return query<Pick<OutreachContact, "id" | "business_name" | "zone" | "category" | "email" | "status" | "sent_at" | "send_claimed_at">
    & { skip_reason: string | null }>(
    `SELECT id, business_name, zone, category, email, status, sent_at::text, send_claimed_at::text, ${skipReason} AS skip_reason
       FROM outreach_contacts c WHERE ($1::text IS NULL OR status = $1) AND ($2 = '' OR category = $2)
      ORDER BY business_name, id`, [status ?? null, category],
  );
}

export function outreachCategories() {
  return query<{ category: string }>("SELECT DISTINCT category FROM outreach_contacts WHERE category IS NOT NULL ORDER BY category");
}

export function outreachCounts() {
  return query<{ status: OutreachStatus; count: number }>("SELECT status, count(*)::int AS count FROM outreach_contacts GROUP BY status");
}

export const OutreachSettingsInput = z.object({
  enabled: z.literal("on").optional().transform((value) => value === "on"),
  daily_limit: z.coerce.number().int().min(1).max(40),
});

export async function outreachSettings() {
  return (await queryOne<z.infer<typeof OutreachSettingsInput>>("SELECT enabled, daily_limit FROM outreach_settings WHERE singleton"))!;
}

export async function updateOutreachSettings(settings: z.infer<typeof OutreachSettingsInput>) {
  await query("UPDATE outreach_settings SET enabled = $1, daily_limit = $2 WHERE singleton", [settings.enabled, settings.daily_limit]);
}

export async function dailyOutreachUsage(now = new Date(), db: Tx = { query }) {
  const [usage] = await db.query<{ sent: number; used: number }>(
    `SELECT count(sent_at)::int AS sent, count(*)::int AS used FROM outreach_contacts
      WHERE (coalesce(sent_at, send_claimed_at) AT TIME ZONE 'Europe/Rome')::date = $1::date`,
    [dateInRome(now)],
  );
  return usage;
}

export function listSuppressions() {
  return query<{ email: string; reason: "unsubscribe" | "bounce" | "manual"; created_at: string }>(
    "SELECT email, reason, created_at::text FROM outreach_suppressions ORDER BY created_at DESC, email",
  );
}

export async function saveContact(id: number, fields: z.infer<typeof ContactFields>, actor: AuditActor) {
  const { business_name, category, zone, address, reason, plan, email, contact_name, phone, website, consent_evidence, public_email, notes } = fields;
  return auditedTransaction(actor, async (tx) => (await tx.query(
    `UPDATE outreach_contacts
        SET business_name = $2, category = $3, zone = $4, address = $5, reason = $6, plan = $7,
            email = $8, contact_name = $9, phone = $10, website = $11, notes = $14,
            consent_evidence = CASE WHEN email IS DISTINCT FROM $8 THEN NULL ELSE $12 END,
            public_email = CASE WHEN email IS DISTINCT FROM $8 THEN false ELSE $13 END,
            status = CASE WHEN status = 'ready' AND (business_name IS DISTINCT FROM $2 OR email IS DISTINCT FROM $8
                            OR consent_evidence IS DISTINCT FROM $12 OR public_email IS DISTINCT FROM $13 OR $12 IS NULL)
                           THEN 'new' ELSE status END
      WHERE id = $1 AND
        ((sent_at IS NULL AND send_claimed_at IS NULL AND status NOT IN ('unsubscribed', 'bounced', 'sent', 'replied', 'interested', 'declined'))
         OR (email IS NOT DISTINCT FROM $8 AND business_name = $2))
      RETURNING id`,
    [id, business_name, category, zone, address, reason, plan, email, contact_name, phone, website, consent_evidence, public_email, notes],
  )).length > 0);
}

export async function saveContactEmail(id: number, email: string | null, actor: AuditActor) {
  return auditedTransaction(actor, async (tx) => (await tx.query(
    `UPDATE outreach_contacts SET email = $2,
            consent_evidence = CASE WHEN email IS DISTINCT FROM $2 THEN NULL ELSE consent_evidence END,
            public_email = CASE WHEN email IS DISTINCT FROM $2 THEN false ELSE public_email END,
            status = CASE WHEN status = 'ready' AND email IS DISTINCT FROM $2 THEN 'new' ELSE status END
      WHERE id = $1 AND sent_at IS NULL AND send_claimed_at IS NULL
        AND status IN ('new', 'ready') RETURNING id`, [id, email],
  )).length > 0);
}

export async function saveOutreachDraft(
  id: number,
  draft: z.infer<typeof MailDraft>,
  intent: "save" | "ready" | "generated",
  actor: AuditActor,
  updatedAt?: string,
) {
  return auditedTransaction(actor, async (tx) => (await tx.query(
    `UPDATE outreach_contacts SET subject = $2, body = $3,
            generated_at = CASE WHEN $4 = 'generated' THEN now() ELSE generated_at END,
            status = CASE WHEN $4 = 'ready' THEN 'ready' ELSE 'new' END, last_error = NULL
      WHERE id = $1 AND status IN ('new', 'ready') AND sent_at IS NULL AND send_claimed_at IS NULL
        AND ($5::timestamptz IS NULL OR updated_at = $5)
        AND ($4 <> 'ready' OR (generated_at IS NOT NULL AND email IS NOT NULL AND consent_evidence IS NOT NULL
          AND NOT EXISTS (SELECT 1 FROM outreach_suppressions s WHERE s.email = outreach_contacts.email)))
      RETURNING id`, [id, draft.subject, draft.body, intent, updatedAt ?? null],
  )).length > 0);
}

export const ManualStatus = z.enum(["new", "replied", "interested", "declined"]);

export async function setManualOutreachStatus(id: number, status: z.infer<typeof ManualStatus>, actor: AuditActor) {
  return auditedTransaction(actor, async (tx) => (await tx.query(
    `UPDATE outreach_contacts SET status = $2
      WHERE id = $1 AND status NOT IN ('unsubscribed', 'bounced') AND send_claimed_at IS NULL
        AND ($2 <> 'new' OR (sent_at IS NULL AND status = 'ready'))
      RETURNING id`, [id, status],
  )).length > 0);
}

export async function addSuppression(tx: Tx, email: string, reason: "unsubscribe" | "bounce" | "manual") {
  await tx.query(`INSERT INTO outreach_suppressions (email, reason) VALUES ($1, $2) ON CONFLICT (email) DO NOTHING`, [email, reason]);
}

export async function suppressContact(id: number, actor: AuditActor) {
  return auditedTransaction(actor, async (tx) => {
    const [contact] = await tx.query<{ email: string | null }>(
      "UPDATE outreach_contacts SET status = 'unsubscribed' WHERE id = $1 RETURNING email", [id],
    );
    if (contact?.email) await addSuppression(tx, contact.email, "manual");
    return !!contact;
  });
}

export async function unsubscribeOutreach(token: string) {
  if (!z.uuid().safeParse(token).success) return;
  await transaction(async (tx) => {
    const [contact] = await tx.query<{ id: number; status: OutreachStatus; email: string | null }>(
      `SELECT id, status, email FROM outreach_contacts WHERE unsubscribe_token = $1 FOR UPDATE`, [token],
    );
    if (!contact) return;
    if (contact.email) await addSuppression(tx, contact.email, "unsubscribe");
    if (contact.status !== "unsubscribed") {
      await tx.query("UPDATE outreach_contacts SET status = 'unsubscribed' WHERE id = $1", [contact.id]);
    }
  });
}
