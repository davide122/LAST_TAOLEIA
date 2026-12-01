import { formatCalendarDate, formatDate, Panel } from "./ui";
import type { ActivityStats } from "@/server/admin/reports";

export const opensDefinition = "Il conteggio registra le schede mostrate da Taoleia in chat.";

export function ActivityStatistics({ stats, report }: { stats: ActivityStats; report?: React.ReactNode }) {
  const total = stats.weeks.reduce((sum, week) => sum + week.opens, 0);
  const max = Math.max(1, ...stats.weeks.map((week) => week.opens));
  return (
    <Panel title="Statistiche" actions={report}>
      <div className="mb-5">
        <p className="font-display text-3xl tabular-nums">{total.toLocaleString("it-IT")}</p>
        <p className="text-sm text-lagoon-700">Aperture nelle ultime 12 settimane</p>
        <p className="mt-1 text-xs text-lagoon-700">{opensDefinition}</p>
      </div>
      <figure className="overflow-x-auto">
        <figcaption className="sr-only">Aperture per settimana, da lunedì</figcaption>
        <ol className="flex min-w-[35rem] items-end gap-2">
          {stats.weeks.map((week) => (
            <li key={week.week} className="min-w-0 flex-1 text-center text-xs">
              <strong className="tabular-nums">{week.opens}</strong>
              <div aria-hidden className="mx-auto mt-1 w-full max-w-9 rounded-t bg-lagoon-700"
                style={{ height: Math.max(2, week.opens / max * 95) }} />
              <time className="block border-t border-sand-200 pt-1 tabular-nums" dateTime={week.week} title={formatCalendarDate(week.week)}>
                {week.week.slice(8, 10)}/{week.week.slice(5, 7)}
              </time>
            </li>
          ))}
        </ol>
      </figure>
      <h3 className="mt-6 font-semibold">Ultime domande che hanno aperto la scheda</h3>
      {stats.questions.length ? (
        <ul className="mt-2 divide-y divide-sand-100 text-sm">
          {stats.questions.map((entry, index) => (
            <li key={index} className="flex flex-wrap justify-between gap-2 py-2">
              <span className="min-w-0 break-words">{entry.question}</span><span className="text-lagoon-700">{formatDate(entry.at)}</span>
            </li>
          ))}
        </ul>
      ) : <p className="mt-2 text-sm text-lagoon-700">Nessuna domanda nel periodo.</p>}
    </Panel>
  );
}
