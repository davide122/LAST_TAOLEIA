import { formatCalendarDate } from "@/features/admin/ui";

export function WeeklyOpens({ weeks }: { weeks: { week: string; opens: number }[] }) {
  const peak = Math.max(1, ...weeks.map(({ opens }) => opens));
  const step = 100 / Math.max(1, weeks.length);
  return <figure className="mt-6">
    <figcaption className="mb-2 text-sm font-medium">Andamento per settimana</figcaption>
    <svg role="img" aria-label="Grafico delle aperture settimanali" className="h-28 w-full text-terracotta-500"
      viewBox="0 0 100 48" preserveAspectRatio="none">
      <line x1="0" x2="100" y1="47" y2="47" stroke="currentColor" opacity=".3" strokeWidth=".5" />
      {weeks.map(({ week, opens }, index) => {
        const height = opens / peak * 42;
        return <rect key={week} x={index * step + step * .18} y={46 - height} width={step * .64} height={height || .7}
          fill="currentColor" opacity={opens ? 1 : .25}>
          <title>{formatCalendarDate(week)} · {opens} aperture</title>
        </rect>;
      })}
    </svg>
    {weeks.length > 0 && <div className="mt-1 flex justify-between text-xs text-lagoon-700" aria-hidden>
      <span>{formatCalendarDate(weeks[0].week)}</span>
      <span>{formatCalendarDate(weeks[weeks.length - 1].week)}</span>
    </div>}
    <ul className="sr-only">
      {weeks.map(({ week, opens }) => <li key={week}>{formatCalendarDate(week)} · {opens} aperture</li>)}
    </ul>
  </figure>;
}
