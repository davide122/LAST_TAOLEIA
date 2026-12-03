import type { ReactNode } from "react";
import { ITINERARY, type Lang } from "@/lib/i18n";
import { imageUrl } from "@/lib/image-url";
import { euro, safeHttpUrl, type Travel } from "@/lib/itinerary";
import { itineraryDisplay } from "@/lib/itinerary-display";
import { appPath, publicPath, publicSlug } from "@/lib/public-links";
import { ShareButton } from "@/features/sharing/ShareButton";
import type { VisitorItinerary, VisitorItineraryStop } from "@/lib/types";

const travelIcons = { walk: "🚶", car: "🚗", bus: "🚌", boat: "⛴", cable_car: "🚡", train: "🚆" };
const chip = "rounded-full px-2.5 py-1 text-xs font-semibold";
const linkClass = "inline-flex min-h-8 items-center gap-1 font-semibold text-terracotta-700 underline-offset-4 hover:underline";

function TravelConnector({ travel, lang }: { travel: Travel; lang: Lang }) {
  const copy = ITINERARY[lang];
  const mode = travel.mode && copy.travel[travel.mode];
  const label = travel.minutes == null ? mode && mode[0] : mode ? mode[1](travel.minutes) : copy.minutes(travel.minutes);
  return (
    <div className="flex items-start gap-2 py-2 text-xs leading-relaxed text-lagoon-800">
      <span aria-hidden className="grid size-5 shrink-0 place-items-center rounded-full bg-lagoon-700/10 text-sm">{travel.mode ? travelIcons[travel.mode] : "↓"}</span>
      <span>{[label, travel.text].filter(Boolean).join(" · ")}</span>
    </div>
  );
}

function StopCard({ stop, lang, onOpenPlace }: { stop: VisitorItineraryStop; lang: Lang; onOpenPlace?: (id: number) => void }) {
  const copy = ITINERARY[lang];
  const image = safeHttpUrl(stop.image);
  const link = safeHttpUrl(stop.link);
  const canNavigate = stop.lat != null && stop.lng != null;
  const time = stop.start && stop.end ? `${stop.start}–${stop.end}` : stop.start || (stop.end && copy.until(stop.end));
  const duration = stop.duration != null && copy.minutes(stop.duration);
  const Heading = onOpenPlace ? "h4" : "h3";
  const placeId = stop.activityId;
  return (
    <div className="min-w-0 space-y-2 rounded-2xl bg-white/80 p-3 ring-1 ring-lagoon-900/8">
      <div className="flex items-start gap-3">
        {image &&
          // eslint-disable-next-line @next/next/no-img-element
          <img src={imageUrl(image, { w: 128, h: 128 })} alt="" loading="lazy"
            className="size-14 shrink-0 rounded-xl bg-sand-200 object-cover" onError={onOpenPlace ? (event) => { event.currentTarget.hidden = true; } : undefined} />}
        <div className="min-w-0">
          {(time || duration) && <p className="text-xs font-medium tabular-nums text-lagoon-700">{[time, duration].filter(Boolean).join(" · ")}</p>}
          <Heading className="wrap-break-word font-display text-lg leading-tight">{stop.title}</Heading>
          {stop.address && <p className="mt-1 wrap-break-word text-xs text-lagoon-700">{stop.address}</p>}
        </div>
      </div>
      {(stop.price != null || stop.priceNote || stop.bookingRequired) && (
        <div className="flex flex-wrap items-center gap-1.5">
          {stop.price != null && <span className={`${chip} bg-lagoon-700/10 text-lagoon-900`}>{stop.price === 0 ? copy.free : euro(stop.price, lang)}</span>}
          {stop.priceNote && <span className="wrap-break-word text-xs text-lagoon-700">{stop.priceNote}</span>}
          {stop.bookingRequired && <span className={`${chip} bg-terracotta-200/45 text-terracotta-700`}>{copy.booking}</span>}
        </div>
      )}
      {stop.description && <p className="wrap-break-word whitespace-pre-line text-sm leading-relaxed text-lagoon-900">{stop.description}</p>}
      {stop.openingHours && <p className="wrap-break-word whitespace-pre-line text-xs leading-relaxed text-lagoon-800"><strong>{copy.hours}</strong> · {stop.openingHours}</p>}
      {stop.tip && <div className="rounded-xl border-l-2 border-terracotta-400 bg-sand-100 px-3 py-2">
        <p className="text-xs font-semibold text-terracotta-700">{copy.tip}</p>
        <p className="mt-0.5 wrap-break-word whitespace-pre-line text-sm leading-relaxed text-lagoon-900">{stop.tip}</p>
      </div>}
      {(stop.activityId || canNavigate || link) && <div className="flex flex-wrap gap-x-3 text-xs">
        {placeId && (onOpenPlace ?
          <button type="button" className={linkClass} onClick={() => onOpenPlace(placeId)}>{copy.open}</button> :
          <a className={linkClass} href={publicPath("place", stop.activitySlug ?? publicSlug(placeId, stop.title), lang)}>{copy.open}</a>)}
        {canNavigate && <a className={linkClass} href={`https://www.google.com/maps/dir/?api=1&destination=${stop.lat},${stop.lng}`}
          target="_blank" rel="noopener noreferrer">{copy.directions} <span aria-hidden>↗</span></a>}
        {link && <a className={linkClass} href={link} target="_blank" rel="noopener noreferrer">{copy.link} <span aria-hidden>↗</span></a>}
      </div>}
    </div>
  );
}

export function ItineraryCard({ itinerary, lang, onOpenPlace, onOpenMap, actions }: {
  itinerary: VisitorItinerary;
  lang: Lang;
  onOpenPlace?: (activityId: number) => void;
  onOpenMap?: (itineraryId: number) => void;
  actions?: ReactNode;
}) {
  const copy = ITINERARY[lang];
  const days = new Map<number, { stop: VisitorItineraryStop; number: number }[]>();
  itinerary.stops.forEach((stop, index) => {
    const row = { stop, number: index + 1 };
    const previous = days.get(stop.day);
    if (previous) previous.push(row);
    else days.set(stop.day, [row]);
  });
  const display = itineraryDisplay(itinerary, lang);
  const { cover, canMap } = display;
  const headerChips = [display.duration, display.difficulty, display.bestTime, display.price && copy.price(display.price)];
  const Heading = onOpenPlace ? "h2" : "h1";
  const DayHeading = onOpenPlace ? "h3" : "h2";
  const mapLabel = <>{copy.map} <span aria-hidden>↗</span></>;

  return (
    <article lang={lang} className="overflow-hidden rounded-3xl bg-sand-50 text-lagoon-900 shadow-xl shadow-lagoon-950/15">
      <header className={`relative isolate flex flex-col justify-end overflow-hidden bg-lagoon-900 bg-linear-to-br from-lagoon-800 to-lagoon-950 px-4 py-5 text-sand-50 sm:px-5 ${cover ? "min-h-55" : ""}`}>
        {cover && <>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={imageUrl(cover, { w: 900, h: 540 })} alt="" className="absolute inset-0 -z-20 size-full object-cover"
            onError={onOpenPlace ? (event) => { event.currentTarget.hidden = true; } : undefined} />
          <div className="absolute inset-0 -z-10 bg-linear-to-t from-lagoon-950 via-lagoon-950/75 to-lagoon-950/10" />
        </>}
        <Heading className={`wrap-break-word font-display leading-tight ${onOpenPlace ? "text-3xl" : "text-4xl sm:text-6xl"}`}>{itinerary.title}</Heading>
        {itinerary.description && <p className="mt-2 wrap-break-word whitespace-pre-line text-sm leading-relaxed text-sand-100">{itinerary.description}</p>}
        <div className="mt-3 flex flex-wrap gap-1.5">
          {headerChips.map((value, index) => value && <span key={index} className={`${chip} bg-sand-50/20 wrap-anywhere`}
            title={index === 2 ? copy.bestTime : undefined}>{value}</span>)}
          {display.incomplete && <span className="self-center text-xs text-sand-100">{copy.incomplete}</span>}
        </div>
      </header>
      <div className="flex flex-wrap items-center gap-4 border-b border-sand-200 px-4 py-3 sm:px-5">
        {canMap && (onOpenMap ?
          <button type="button" className={`${linkClass} text-sm`} onClick={() => onOpenMap(itinerary.id)}>{mapLabel}</button> :
          <a className={`${linkClass} text-sm`} href={appPath(lang, { itinerary: String(itinerary.id) })}>{mapLabel}</a>)}
        <ShareButton path={publicPath("itinerary", itinerary.slug ?? publicSlug(itinerary.id, itinerary.title), lang)} title={itinerary.title} lang={lang} />
      </div>
      {actions && <div className="border-b border-sand-200 px-4 py-4 sm:px-5">{actions}</div>}
      <div className="space-y-5 px-3 py-4 sm:px-5">
        {[...days].map(([day, stops]) => <section key={day}>
          <DayHeading className="mb-3 wrap-break-word text-sm font-semibold text-terracotta-700">
            {copy.day} {day}{itinerary.dayTitles?.[day - 1] && ` · ${itinerary.dayTitles[day - 1]}`}
          </DayHeading>
          <ol start={stops[0].number} className="ml-3 border-l border-terracotta-200">
            {stops.map(({ stop, number }, index) => <li key={number} className="relative pl-4 pb-2 last:pb-0 sm:pl-5">
              <span aria-hidden className="absolute -left-3 top-2 grid size-6 place-items-center rounded-full bg-lagoon-900 text-xs font-semibold text-sand-50">{number}</span>
              <StopCard stop={stop} lang={lang} onOpenPlace={onOpenPlace} />
              {stop.travel && index < stops.length - 1 && <TravelConnector travel={stop.travel} lang={lang} />}
            </li>)}
          </ol>
        </section>)}
        {itinerary.notes && <div className="rounded-2xl bg-sand-100 p-3">
          <DayHeading className="font-semibold">{copy.notes}</DayHeading>
          <p className="mt-1 wrap-break-word whitespace-pre-line text-sm leading-relaxed">{itinerary.notes}</p>
        </div>}
      </div>
    </article>
  );
}
