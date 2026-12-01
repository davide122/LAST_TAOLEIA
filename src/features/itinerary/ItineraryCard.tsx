"use client";

import { ITINERARY, type Lang } from "@/lib/i18n";
import type { VisitorItinerary } from "@/lib/types";

export function ItineraryCard({ itinerary, lang, onOpenPlace }: {
  itinerary: VisitorItinerary;
  lang: Lang;
  onOpenPlace: (activityId: number) => void;
}) {
  const copy = ITINERARY[lang];
  const days = new Map<number, { stop: VisitorItinerary["stops"][number]; number: number }[]>();
  itinerary.stops.forEach((stop, index) => {
    const row = { stop, number: index + 1 };
    const previous = days.get(stop.day);
    if (previous) previous.push(row);
    else days.set(stop.day, [row]);
  });
  return (
    <article lang={lang} className="overflow-hidden rounded-3xl bg-sand-50 text-lagoon-900 shadow-xl shadow-black/20">
      <header className="space-y-2 bg-lagoon-900 p-5 text-sand-50">
        <p className="text-xs font-semibold tracking-wide text-terracotta-300">{itinerary.durationLabel || copy.days(itinerary.days)}</p>
        <h2 className="font-display text-2xl">{itinerary.title}</h2>
        {itinerary.description && <p className="whitespace-pre-line text-sm leading-relaxed text-sand-100">{itinerary.description}</p>}
      </header>
      <div className="space-y-5 p-5">
        {[...days].map(([day, stops]) => <section key={day}>
          <h3 className="mb-3 text-sm font-semibold text-terracotta-700">{copy.day} {day}</h3>
          <ol start={stops[0].number} className="ml-3 border-l-2 border-terracotta-200">
            {stops.map(({ stop, number }) => <li key={number} className="relative pb-4 pl-6 last:pb-0">
              <span aria-hidden className="absolute -left-3 top-0 grid size-6 place-items-center rounded-full bg-lagoon-900 text-xs font-semibold text-sand-50">{number}</span>
              <p className="text-xs tabular-nums text-lagoon-700"><time>{stop.start}</time>–<time>{stop.end}</time></p>
              <h4 className="mt-1 font-semibold">{stop.title}</h4>
              {stop.description && <p className="mt-1 whitespace-pre-line text-sm text-lagoon-800">{stop.description}</p>}
              {stop.activityId && <button type="button" className="mt-2 text-sm font-medium text-terracotta-700 hover:underline"
                onClick={() => onOpenPlace(stop.activityId!)}>{copy.open}</button>}
            </li>)}
          </ol>
        </section>)}
      </div>
    </article>
  );
}
