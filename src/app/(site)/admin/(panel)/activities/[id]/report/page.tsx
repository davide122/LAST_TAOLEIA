import Link from "next/link";
import { notFound } from "next/navigation";
import { requireAdminPage } from "@/server/auth/guard";
import { EntityId } from "@/server/admin/validation";
import { getActivityReport, presetPeriod, reportPeriod, reportPeriods } from "@/server/admin/reports";
import { dateInRome } from "@/server/sponsorship/dates";
import { opensDefinition } from "@/features/admin/ActivityStatistics";
import { PrintButton } from "@/features/admin/PrintButton";
import { formatCalendarDate, formatMoney, inputClass, Notice, PageHeader, Panel } from "@/features/admin/ui";
import "./print.css";

export default async function ReportPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, unknown>> }) {
  await requireAdminPage("admin");
  const [route, filters] = await Promise.all([params, searchParams]);
  const id = EntityId.safeParse(Number(route.id)).data;
  if (!id) notFound();
  const today = dateInRome();
  const period = reportPeriod(filters, today);
  const invalidPeriod = (filters.from !== undefined || filters.to !== undefined) && (period.from !== filters.from || period.to !== filters.to);
  const report = await getActivityReport(id, period);
  if (!report) notFound();

  return (
    <article className="partner-report space-y-5">
      <Link href={`/admin/activities/${id}#statistiche`} className="text-sm underline print:hidden">← Torna alla scheda</Link>
      <PageHeader title={report.name} subtitle={`Report per il partner · ${formatCalendarDate(period.from)} – ${formatCalendarDate(period.to)}`}
        actions={!invalidPeriod && <span className="print:hidden"><PrintButton /></span>} />
      <div className="space-y-3 print:hidden">
        {invalidPeriod && <Notice tone="error">Periodo non valido. Seleziona un inizio e una fine fino a oggi.</Notice>}
        <form className="flex flex-wrap items-end gap-2">
          <label className="grid gap-1 text-sm">Dal
            <input className={inputClass} name="from" type="date" defaultValue={period.from} max={today} required />
          </label>
          <label className="grid gap-1 text-sm">Al
            <input className={inputClass} name="to" type="date" defaultValue={period.to} max={today} required />
          </label>
          <button className="h-10 rounded-xl bg-lagoon-900 px-4 text-sm text-white">Applica periodo</button>
        </form>
        <div className="flex flex-wrap gap-3 text-sm">
          {reportPeriods.map((days) => {
            const preset = presetPeriod(days, today);
            return <Link key={days} className="underline" href={`?from=${preset.from}&to=${preset.to}`}>Ultimi {days} giorni</Link>;
          })}
        </div>
      </div>
      <Panel title="Aperture della scheda">
        <p className="font-display text-4xl tabular-nums">{report.opens.toLocaleString("it-IT")}</p>
        <p className="mt-1 text-sm">{opensDefinition}</p>
      </Panel>
      <Panel title="Domande più frequenti">
        {report.questions.length ? <ol className="divide-y divide-sand-100 text-sm">
          {report.questions.map(({ question, opens }, index) => (
            <li key={index} className="flex justify-between gap-4 py-2"><span className="break-all">{question}</span><strong>{opens}</strong></li>
          ))}
        </ol> : <p className="text-sm">Nessuna domanda nel periodo.</p>}
      </Panel>
      <Panel title="Pagamenti ricevuti nel periodo">
        {report.payments.length ? (
          <table className="w-full text-left text-sm">
            <thead><tr className="border-b border-sand-200"><th className="py-2">Data pagamento</th><th>Copertura</th><th className="text-right">Importo</th></tr></thead>
            <tbody className="divide-y divide-sand-100">
              {report.payments.map((payment) => (
                <tr key={payment.id}><td className="py-2">{formatCalendarDate(payment.paid_at)}</td>
                  <td>{formatCalendarDate(payment.period_start)} – {formatCalendarDate(payment.period_end)}</td>
                  <td className="text-right tabular-nums">{formatMoney(payment.amount_cents, payment.currency)}</td></tr>
              ))}
            </tbody>
          </table>
        ) : <p className="text-sm">Nessun pagamento nel periodo.</p>}
      </Panel>
    </article>
  );
}
