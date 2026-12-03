import "server-only";
import { randomUUID } from "node:crypto";
import { setTimeout as pause } from "node:timers/promises";
import { z } from "zod";
import { LEGAL } from "@/lib/legal";
import {
  OUTREACH_BATCH_CAP, type OutreachBatch, type OutreachOutcome, type OutreachPlan, type OutreachRecipient, type OutreachSelection,
} from "@/lib/outreach-batch";
import { renderOutreachEmail } from "@/lib/outreach-email";
import { siteUrl } from "@/lib/site";
import { auditedTransaction, type AuditActor } from "../admin/audit";
import { query, queryOne, transaction } from "../db";
import { smtpTransport } from "../mail";
import { addSuppression, dailyOutreachUsage, outreachSettings, skipReason } from "./contacts";

type Mailer = NonNullable<ReturnType<typeof smtpTransport>>;
type Message = { email: string; subject: string; body: string; unsubscribe_token: string; public_email: boolean };
type Candidate = OutreachRecipient & { skip_reason: string | null };
type ConfirmedRecipient = Pick<OutreachRecipient, "id" | "updated_at">;

const smtpTimeout = 20_000;
// Leave time within the 90-second route limit for SMTP and the final database writes.
const startBudget = 60_000;
const hoursMessage = "L’invio è disponibile dal lunedì al venerdì, dalle 9:00 alle 18:00 (ora di Roma).";
const disabledMessage = "L’invio manuale è disattivato.";
const limitMessage = "Limite giornaliero raggiunto.";
const budgetMessage = "Tempo del lotto esaurito. Puoi inviare i contatti rimasti in un altro lotto.";
const sizeMessage = `Seleziona da 1 a ${OUTREACH_BATCH_CAP} contatti per lotto.`;
const candidateColumns = `id, business_name, updated_at::text, ${skipReason} AS skip_reason`;

const romeHours = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Rome", weekday: "short", hour: "numeric", hourCycle: "h23" });

function inSendingHours(now: Date) {
  const parts = romeHours.formatToParts(now);
  const weekday = parts.find((part) => part.type === "weekday")?.value;
  const hour = Number(parts.find((part) => part.type === "hour")?.value);
  return weekday !== "Sat" && weekday !== "Sun" && hour >= 9 && hour < 18;
}

export function senderConfigured() {
  return !LEGAL.isDraft && [LEGAL.controller, LEGAL.vat, LEGAL.address].every((field) => field.trim() && !field.includes("["))
    && z.email().safeParse(LEGAL.email).success;
}

function sendingBlock(enabled: boolean, now: Date) {
  if (!enabled) return disabledMessage;
  if (!senderConfigured()) return "Completa i dati del mittente prima di inviare.";
  if (!inSendingHours(now)) return hoursMessage;
  if (!siteUrl().startsWith("https://")) return "Per inviare serve l’indirizzo HTTPS del sito pubblico.";
}

function ownerEmail(smtpUser: string) {
  for (const address of [process.env.LEADS_NOTIFY_EMAIL, process.env.SEED_ADMIN_EMAIL, smtpUser]) {
    const result = z.email().safeParse(address?.trim());
    if (result.success) return result.data;
  }
  throw new Error("Indirizzo del proprietario non configurato.");
}

function sendEmail(mailer: Mailer, message: Message, replyTo: string) {
  // Nodemailer 10 supports a per-message abort signal on the SMTP transport.
  const options = {
    from: mailer.from, to: message.email, replyTo, subject: message.subject,
    signal: AbortSignal.timeout(smtpTimeout),
    ...renderOutreachEmail({
      body: message.body, token: message.unsubscribe_token, baseUrl: siteUrl(), publicEmail: message.public_email,
    }),
  };
  return mailer.client.sendMail(options);
}

export async function sendOutreachTest(draft: Pick<Message, "subject" | "body" | "public_email">) {
  const mailer = smtpTransport();
  if (!mailer) throw new Error("SMTP non configurato.");
  const email = ownerEmail(mailer.from.address);
  const result = await sendEmail(mailer, { ...draft, subject: `[Prova] ${draft.subject}`, email, unsubscribe_token: randomUUID() }, email);
  if (!result.accepted.length) throw new Error("Il server SMTP ha rifiutato la prova.");
}

function classifySmtpError(error: unknown) {
  const { command, responseCode, code, timeoutType, syscall } = z.object({
    command: z.string().optional(), responseCode: z.number().optional(), code: z.string().optional(),
    timeoutType: z.string().optional(), syscall: z.string().optional(),
  }).safeParse(error).data ?? {};
  const rejected = responseCode !== undefined && responseCode >= 400 && responseCode < 600;
  if (command === "RCPT TO" && rejected && responseCode >= 500) return "bounce";
  // A socket error during DATA may arrive after acceptance. Only retry
  // a definitive SMTP refusal or a failure known to precede DATA.
  const beforeData = ["EAUTH", "EDNS", "ETLS"].includes(code ?? "") || syscall === "connect"
    || ["CONNECT_TIMEOUT", "GREETING_TIMEOUT", "UPGRADE_TIMEOUT"].includes(timeoutType ?? "")
    || /^(EHLO|HELO|STARTTLS|AUTH|MAIL FROM|RCPT TO)\b/.test(command ?? "");
  return beforeData || (command === "DATA" && rejected) ? "retry" : "unknown";
}

function withReason(contact: Pick<OutreachRecipient, "id" | "business_name">, status: OutreachOutcome["status"], reason?: string): OutreachOutcome {
  return { id: contact.id, business_name: contact.business_name, status, reason };
}

function candidatesForIds(ids: number[]) {
  return query<Candidate>(`SELECT ${candidateColumns} FROM outreach_contacts c WHERE id = ANY($1::int[])`, [ids]);
}

export async function planOutreach(selection: OutreachSelection, now = new Date()): Promise<OutreachPlan> {
  const settings = await outreachSettings();
  const message = sendingBlock(settings.enabled, now);
  if (message) return { recipients: [], outcomes: [], message };

  const { used } = await dailyOutreachUsage(now);
  const available = Math.max(0, settings.daily_limit - used);
  const recipients: OutreachRecipient[] = [];
  const outcomes: OutreachOutcome[] = [];

  if ("next" in selection) {
    if (!available) return { recipients, outcomes, message: limitMessage };
    const next = await query<OutreachRecipient>(
      `SELECT id, business_name, updated_at FROM (
         SELECT ${candidateColumns} FROM outreach_contacts c WHERE status = 'ready'
       ) candidates WHERE skip_reason IS NULL ORDER BY id LIMIT $1`,
      [Math.min(selection.next, available, OUTREACH_BATCH_CAP)],
    );
    return { recipients: next, outcomes, message: next.length ? undefined : "La coda non ha contatti pronti per l’invio." };
  }

  const candidates = new Map((await candidatesForIds(selection.ids)).map((row) => [row.id, row]));
  for (const id of selection.ids) {
    const row = candidates.get(id);
    if (!row) outcomes.push(withReason({ id, business_name: `Contatto #${id}` }, "skipped", "Contatto non trovato."));
    else if (row.skip_reason) outcomes.push(withReason(row, "skipped", row.skip_reason));
    else if (recipients.length >= available) outcomes.push(withReason(row, "skipped", limitMessage));
    else recipients.push({ id: row.id, business_name: row.business_name, updated_at: row.updated_at });
  }
  return { recipients, outcomes, message: recipients.length ? undefined : "Nessun contatto selezionato può essere inviato." };
}

async function claimContact(contact: ConfirmedRecipient, runId: string, clock: () => Date, deadline: number) {
  return transaction(async (tx) => {
    await tx.query("SET LOCAL lock_timeout = '2s'");
    const [active] = await tx.query<{ daily_limit: number }>(
      `SELECT daily_limit FROM outreach_settings WHERE singleton AND enabled AND run_id = $1
         AND running_until > clock_timestamp() FOR SHARE`, [runId],
    );
    if (!active) return "L’invio è stato disattivato o il lotto è scaduto.";

    await tx.query("SELECT id FROM outreach_contacts WHERE id = $1 FOR UPDATE", [contact.id]);
    const [candidate] = await tx.query<Candidate>(
      `SELECT ${candidateColumns} FROM outreach_contacts c WHERE id = $1`, [contact.id],
    );
    if (!candidate) return "Contatto non trovato.";
    if (candidate.skip_reason) return candidate.skip_reason;
    if (candidate.updated_at !== contact.updated_at) return "La scheda è cambiata. Selezionala di nuovo.";
    const now = clock();
    if (!inSendingHours(now)) return hoursMessage;
    if ((await dailyOutreachUsage(now, tx)).used >= active.daily_limit) return limitMessage;
    if (performance.now() >= deadline) return budgetMessage;

    // Commit the claim before SMTP so a crash after acceptance cannot cause a duplicate.
    await tx.query("UPDATE outreach_contacts SET send_claimed_at = $2, last_error = NULL WHERE id = $1", [contact.id, now]);
  });
}

async function deliverContact(
  contact: Pick<OutreachRecipient, "id" | "business_name">, runId: string, mailer: Mailer,
  replyTo: string, clock: () => Date, deadline: number, actor: AuditActor,
): Promise<OutreachOutcome & { stop?: boolean }> {
  const { id } = contact;
  return auditedTransaction(actor, async (tx) => {
    await tx.query("SET LOCAL lock_timeout = '2s'");
    const [active] = await tx.query<{ daily_limit: number }>(
      `SELECT daily_limit FROM outreach_settings WHERE singleton AND enabled AND run_id = $1
         AND running_until > clock_timestamp() FOR SHARE`, [runId],
    );
    // Manual suppression and public unsubscribe take the same row lock.
    const [message] = await tx.query<Message>(
      `SELECT email, subject, body, unsubscribe_token, public_email FROM outreach_contacts
        WHERE id = $1 AND status = 'ready' AND sent_at IS NULL AND send_claimed_at IS NOT NULL FOR UPDATE`, [id],
    );
    const suppressed = message && (await tx.query("SELECT 1 FROM outreach_suppressions WHERE email = $1", [message.email])).length > 0;
    const now = clock();
    const rejection = !active ? "L’invio è stato disattivato o il lotto è scaduto."
      : !message || suppressed ? "Recapito escluso dagli invii."
      : !inSendingHours(now) ? hoursMessage
      : (await dailyOutreachUsage(now, tx)).used > active.daily_limit ? limitMessage : null;
    const skip = rejection ?? (performance.now() >= deadline ? budgetMessage : null);
    if (!message || skip) {
      await tx.query("UPDATE outreach_contacts SET send_claimed_at = NULL WHERE id = $1", [id]);
      return withReason(contact, "skipped", skip ?? "Recapito escluso dagli invii.");
    }

    let delivery: "sent" | "bounce" | "retry" | "unknown";
    try {
      const info = await sendEmail(mailer, message, replyTo);
      delivery = info.accepted.length ? "sent" : info.rejected.length ? "bounce" : "unknown";
    } catch (error) {
      delivery = classifySmtpError(error);
    }

    if (delivery === "sent") {
      await tx.query(
        "UPDATE outreach_contacts SET status = 'sent', sent_at = $2, send_claimed_at = NULL WHERE id = $1", [id, clock()],
      );
      return withReason(contact, "sent");
    }
    if (delivery === "bounce") {
      const reason = "Destinatario rifiutato dal server SMTP.";
      await addSuppression(tx, message.email, "bounce");
      await tx.query(
        "UPDATE outreach_contacts SET status = 'bounced', send_claimed_at = NULL, last_error = $2 WHERE id = $1", [id, reason],
      );
      return withReason(contact, "failed", reason);
    }

    const reason = delivery === "retry"
      ? "Invio SMTP non riuscito. Il contatto resta in coda."
      : "Esito SMTP incerto. Un nuovo invio è bloccato per evitare un doppione.";
    await tx.query(
      `UPDATE outreach_contacts SET last_error = $2,
              send_claimed_at = CASE WHEN $3 THEN NULL ELSE send_claimed_at END WHERE id = $1`,
      [id, reason, delivery === "retry"],
    );
    return { ...withReason(contact, "failed", reason), stop: true };
  });
}

export async function runOutreach(recipients: ConfirmedRecipient[], actor: AuditActor, now?: Date): Promise<OutreachBatch> {
  if (!recipients.length || recipients.length > OUTREACH_BATCH_CAP || new Set(recipients.map(({ id }) => id)).size !== recipients.length) {
    return { outcomes: [], message: sizeMessage };
  }
  const deadline = performance.now() + startBudget;
  const clock = () => now ?? new Date();
  const rows = new Map((await candidatesForIds(recipients.map(({ id }) => id))).map((row) => [row.id, row]));
  const name = (id: number) => rows.get(id) ?? { id, business_name: `Contatto #${id}` };
  const skipped = (message: string): OutreachBatch => ({
    message, outcomes: recipients.map(({ id }) => withReason(name(id), "skipped", message)),
  });
  const settings = await outreachSettings();
  const block = sendingBlock(settings.enabled, clock());
  if (block) return skipped(block);

  const mailer = smtpTransport();
  if (!mailer || !z.email().safeParse(mailer.from.address).success) return skipped("Configura SMTP per poter inviare.");
  const replyTo = ownerEmail(mailer.from.address);
  const runId = randomUUID();
  const acquired = await queryOne(
    `UPDATE outreach_settings SET run_id = $1, running_until = clock_timestamp() + interval '2 minutes'
      WHERE singleton = (
        SELECT singleton FROM outreach_settings WHERE singleton AND enabled
          AND (running_until IS NULL OR running_until <= clock_timestamp()) FOR UPDATE SKIP LOCKED
      ) RETURNING singleton`,
    [runId],
  );
  if (!acquired) {
    return skipped((await outreachSettings()).enabled ? "C’è già un invio in corso." : disabledMessage);
  }

  const outcomes: OutreachOutcome[] = [];
  let stopMessage: string | undefined;
  let nextSend = 0;
  try {
    for (const recipient of recipients) {
      const contact = name(recipient.id);
      if (!stopMessage) {
        const delay = nextSend - performance.now();
        if (delay > 0) await pause(Math.ceil(delay));
        if (performance.now() >= deadline) stopMessage = budgetMessage;
      }
      if (stopMessage) {
        outcomes.push(withReason(contact, "skipped", stopMessage));
        continue;
      }

      try {
        const rejection = await claimContact(recipient, runId, clock, deadline);
        if (rejection) {
          outcomes.push(withReason(contact, "skipped", rejection));
          continue;
        }
        const { stop, ...outcome } = await deliverContact(contact, runId, mailer, replyTo, clock, deadline, actor);
        outcomes.push(outcome);
        nextSend = performance.now() + 3000;
        if (stop) stopMessage = "Lotto interrotto per un errore SMTP.";
      } catch {
        outcomes.push(withReason(contact, "failed", "Esito da verificare nella scheda prima di riprovare."));
        stopMessage = "Lotto interrotto durante il salvataggio dell’esito.";
      }
    }
  } finally {
    await query("UPDATE outreach_settings SET run_id = NULL, running_until = NULL WHERE singleton AND run_id = $1", [runId])
      .catch(() => { console.error("[outreach] Impossibile rilasciare il lotto. Il blocco scadrà."); });
  }
  return { outcomes, message: stopMessage };
}
