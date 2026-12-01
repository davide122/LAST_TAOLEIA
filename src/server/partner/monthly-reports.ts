import "server-only";
import { siteUrl } from "@/lib/site";
import { getMonthlyPartnerMetrics, type ReportPeriod } from "../admin/reports";
import { query, queryOne } from "../db";
import { smtpTransport } from "../mail";
import { dateInRome } from "../sponsorship/dates";
import { getCategoryPosition } from "./dashboard";
import { anonymizeQuestion } from "./questions";

type Recipient = { id: number; activity_id: number; email: string; name: string };
type Delivery = "sent" | "retry" | "uncertain";
const monthFormatter = new Intl.DateTimeFormat("it-IT", { month: "long", year: "numeric", timeZone: "UTC" });
const number = new Intl.NumberFormat("it-IT");

export function previousMonthForRun(now: Date): ReportPeriod | null {
  const today = dateInRome(now);
  if (!today.endsWith("-01")) return null;
  const last = new Date(`${today}T00:00:00Z`);
  last.setUTCDate(0);
  const to = last.toISOString().slice(0, 10);
  return { from: `${to.slice(0, 7)}-01`, to };
}

export async function sendMonthlyPartnerReports(period: ReportPeriod, now: Date) {
  const smtp = smtpTransport();
  if (!smtp) return { sent: 0, failed: 0, uncertain: 0, skipped: 0, configured: false };

  const recipients = await query<Recipient>(
    `SELECT p.id, p.activity_id, p.email, a.name
       FROM partner_users p JOIN activities a ON a.id = p.activity_id
      WHERE NOT p.disabled
        AND EXISTS (SELECT 1 FROM verified_activity_payments v WHERE v.activity_id = p.activity_id
                      AND v.currency = 'EUR' AND v.amount_cents > 0 AND $1::date BETWEEN v.period_start AND v.period_end)
        AND NOT EXISTS (SELECT 1 FROM partner_report_sends s WHERE s.partner_user_id = p.id AND s.report_month = $2::date)
      ORDER BY p.activity_id, p.id`,
    [dateInRome(now), period.from],
  );
  const month = monthFormatter.format(new Date(`${period.from}T00:00:00Z`));
  const result = { sent: 0, failed: 0, uncertain: 0, skipped: 0, configured: true };
  let prepared: { activity: number; text: string } | undefined;
  for (const recipient of recipients) {
    try {
      if (prepared?.activity !== recipient.activity_id) {
        prepared = { activity: recipient.activity_id, text: await reportText(recipient, period, month) };
      }
      const claim = await queryOne(
        `INSERT INTO partner_report_sends (partner_user_id, report_month) VALUES ($1, $2::date)
          ON CONFLICT DO NOTHING RETURNING partner_user_id`, [recipient.id, period.from],
      );
      if (!claim) {
        result.skipped++;
        continue;
      }

      const outcome = await deliver(smtp, recipient.email, `Taoleia · Riepilogo di ${month}`, prepared.text);
      if (outcome === "sent") {
        await query("UPDATE partner_report_sends SET sent_at = now() WHERE partner_user_id = $1 AND report_month = $2::date",
          [recipient.id, period.from]).catch(() => {
          // A persisted claim still prevents duplicate delivery.
          console.error("[partner-reports] delivery accepted but receipt could not be recorded", recipient.id);
        });
        result.sent++;
      } else if (outcome === "retry") {
        await query("DELETE FROM partner_report_sends WHERE partner_user_id = $1 AND report_month = $2::date",
          [recipient.id, period.from]);
        result.failed++;
      } else {
        result.uncertain++;
        console.warn("[partner-reports] delivery outcome uncertain", recipient.id);
      }
    } catch {
      result.failed++;
      console.warn("[partner-reports] report failed", recipient.id);
    }
  }
  return result;
}

async function deliver(smtp: NonNullable<ReturnType<typeof smtpTransport>>, to: string, subject: string, text: string): Promise<Delivery> {
  try {
    const info = await smtp.client.sendMail({ from: smtp.from, to, subject, text });
    return info.accepted.length ? "sent" : "retry";
  } catch (error) {
    // A definitive SMTP rejection can be retried. A disconnect after DATA may
    // have happened after acceptance, so keep the claim for ambiguous errors.
    if (error && typeof error === "object" && "responseCode" in error
      && typeof error.responseCode === "number" && error.responseCode >= 400 && error.responseCode < 600) return "retry";
    return "uncertain";
  }
}

async function reportText(recipient: Recipient, period: ReportPeriod, month: string) {
  const [metrics, position] = await Promise.all([
    getMonthlyPartnerMetrics(recipient.activity_id, period), getCategoryPosition(recipient.activity_id, period),
  ]);
  if (!metrics) throw new Error("Missing monthly metrics");
  const grouped = new Map<string, number>();
  for (const { question, opens } of metrics.questions) {
    const masked = anonymizeQuestion(question).toLocaleLowerCase("it-IT");
    if (/\p{L}/u.test(masked)) grouped.set(masked, (grouped.get(masked) ?? 0) + opens);
  }
  const questions = [...grouped].sort(([a, first], [b, second]) => second - first || a.localeCompare(b, "it")).slice(0, 5);
  return [
    `Ciao, ecco il riepilogo di ${month} per ${recipient.name}.`,
    "",
    `Aperture della scheda in chat · ${number.format(metrics.opens)}`,
    position ? `Posizione per aperture nella categoria ${position.category} · ${position.rank}ª su ${position.places}`
      : "Posizione per aperture nella categoria · non disponibile",
    `Utilizzi delle offerte registrati · ${number.format(metrics.redeemed)}`,
    `Richieste di prenotazione ricevute · ${number.format(metrics.bookings)} (${number.format(metrics.confirmed)} confermate)`,
    "",
    "Domande più frequenti prima dell’apertura della scheda (anonimizzate)",
    ...(questions.length ? questions.map(([question, opens]) => `- ${question} · ${number.format(opens)}`)
      : ["Nessuna domanda disponibile."]),
    "",
    `Apri l’area partner · ${siteUrl()}/partner`,
    "",
    "Taoleia",
  ].join("\n");
}
