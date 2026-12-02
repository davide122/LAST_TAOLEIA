"use client";

import { imageUrl } from "@/lib/image-url";
import { useEffect, useRef, useState } from "react";
import { STRINGS, type Lang } from "@/lib/i18n";
import type { ActivityCard, MapPoint } from "@/lib/types";
import { mapPlaceCategory, translatedLabel } from "./categories";
import { mapCopy } from "./copy";
import { AvailabilityBadge } from "../availability/AvailabilityBadge";
import { directionsUrl } from "./geo";

export function PartnerTag({ lang }: { lang: Lang }) {
  return <span className="inline-flex w-fit rounded-full bg-[#f3e8cd] px-2 py-0.5 text-[11px] font-semibold text-[#704b17]">{mapCopy[lang].partner}</span>;
}

export function CategoryName({ point, lang }: { point: MapPoint; lang: Lang }) {
  const match = mapPlaceCategory(point);
  return match ? translatedLabel(match.labels, lang) : point.category;
}

export function Distance({ km, lang }: { km: number; lang: Lang }) {
  const meters = km < 1;
  return new Intl.NumberFormat(lang, {
    style: "unit", unit: meters ? "meter" : "kilometer", maximumFractionDigits: meters ? 0 : 1,
  }).format(meters ? km * 1000 : km);
}

const secondary = "rounded-xl border border-lagoon-900/15 px-3 py-2 text-sm font-medium hover:bg-sand-100";

export function PlaceSheet({ point, lang, km, onBack, onAsk }: {
  point: MapPoint; lang: Lang; km?: number; onBack: () => void; onAsk: (name: string) => void;
}) {
  const [detail, setDetail] = useState<{ card?: ActivityCard; error?: boolean } | null>(null);
  const [retry, setRetry] = useState(0);
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const t = STRINGS[lang];
  const copy = mapCopy[lang];

  useEffect(() => { heading.current?.focus({ preventScroll: true }); }, []);
  useEffect(() => {
    const controller = new AbortController();
    fetch(`/api/activities/${point.id}?lang=${lang}`, { signal: controller.signal })
      .then((response) => {
        if (!response.ok) throw new Error("place");
        return response.json() as Promise<{ card: ActivityCard }>;
      })
      .then((data) => { if (!controller.signal.aborted) setDetail(data); })
      .catch(() => { if (!controller.signal.aborted) setDetail({ error: true }); });
    return () => controller.abort();
  }, [lang, point.id, retry]);

  const card = detail?.card;
  const photo = card?.images[0]?.url ?? point.image;
  const info = card && [
    [t.hours, card.openingHours], [t.menu, card.menu], [t.prices, card.prices],
    [t.tickets, card.ticketInfo], [t.offers, card.offers], [t.specialties, card.specialties],
  ].filter(([, value]) => value?.trim());

  return (
    <section className="space-y-3 pb-2">
      <button type="button" onClick={onBack} className="text-sm font-medium text-lagoon-700 hover:underline">← {copy.list}</button>
      {photo && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={imageUrl(photo, { w: 480, h: 240, dpr: true })} alt={card?.images[0]?.alt ?? ""} className="aspect-[16/8] w-full rounded-2xl object-cover" />
      )}
      <div>
        <div className="mb-1 flex flex-wrap items-center gap-2 text-xs font-medium text-lagoon-700">
          <CategoryName point={point} lang={lang} />
          {(card ? card.partner : point.sponsored) && <PartnerTag lang={lang} />}
        </div>
        <h2 ref={heading} tabIndex={-1} className="font-display text-2xl leading-tight focus-visible:outline-none">{point.name}</h2>
        <AvailabilityBadge availability={card?.availability} lang={lang} />
        {(card?.address || km !== undefined) && <p className="mt-1 text-sm text-lagoon-700">
          {card?.address}{card?.address && km !== undefined && " · "}{km !== undefined && <Distance km={km} lang={lang} />}
        </p>}
      </div>
      {card?.openingHours && <p className="whitespace-pre-line text-sm"><strong className="mr-1">{t.hours}</strong> {card.openingHours}</p>}
      {detail?.error && (
        <div role="status" className="flex items-center gap-3 text-xs text-lagoon-700">
          {t.error}
          <button type="button" className="font-semibold underline" onClick={() => { setDetail(null); setRetry(retry + 1); }}>{copy.retry}</button>
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={() => onAsk(point.name)}
          className="rounded-xl bg-lagoon-900 px-3 py-2 text-sm font-semibold text-white hover:bg-lagoon-700">{t.askAbout}</button>
        <a href={directionsUrl(point)} target="_blank" rel="noopener noreferrer" className={secondary}>{copy.directions} ↗</a>
        <button type="button" disabled={!card} onClick={() => dialog.current?.showModal()} className={`${secondary} disabled:opacity-50`}>
          {copy.card}
        </button>
      </div>
      {card && (
        <dialog ref={dialog} aria-label={card.name} className="fixed inset-0 m-auto max-h-[85dvh] w-[min(94vw,36rem)] overflow-auto rounded-2xl bg-sand-50 p-5 text-lagoon-900 shadow-xl backdrop:bg-lagoon-950/60">
          <div className="mb-3 flex items-start justify-between gap-3">
            <div>
              {card.partner && <PartnerTag lang={lang} />}
              <h2 className="font-display text-2xl">{card.name}</h2>
              <AvailabilityBadge availability={card.availability} lang={lang} />
            </div>
            <form method="dialog"><button className={secondary}>{t.close}</button></form>
          </div>
          {card.address && <p className="mb-3 text-sm text-lagoon-700">{card.address}</p>}
          {card.description && <p className="whitespace-pre-wrap break-words leading-relaxed">{card.description}</p>}
          {info && info.length > 0 && <dl className="mt-4 space-y-3 border-t border-sand-200 pt-4 text-sm">
            {info.map(([label, value]) => <div key={label}><dt className="font-semibold">{label}</dt><dd className="whitespace-pre-wrap break-words">{value}</dd></div>)}
          </dl>}
          {card.facts?.length ? <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
            {card.facts.map(({ label, value }) => <div key={label}><dt className="font-semibold">{label}</dt><dd>{value}</dd></div>)}
          </dl> : null}
          {card.images.length > 0 && <div className="mt-4 grid grid-cols-2 gap-2">
            {card.images.map((image, index) => (
              // eslint-disable-next-line @next/next/no-img-element
              <img key={index} src={imageUrl(image.url, { w: 320, h: 240 })} alt={image.alt ?? ""} loading="lazy" className="aspect-[4/3] w-full rounded-lg object-cover" />
            ))}
          </div>}
          <div className="mt-4 flex flex-wrap gap-2">
            {card.website && /^https?:\/\//i.test(card.website) && <a className={secondary} href={card.website} target="_blank" rel="noopener noreferrer">{t.website} ↗</a>}
            {card.phone && <a className={secondary} href={`tel:${card.phone.replace(/[^\d+]/g, "")}`}>{t.call}</a>}
            <a className={secondary} href={directionsUrl(point)} target="_blank" rel="noopener noreferrer">{copy.directions} ↗</a>
          </div>
        </dialog>
      )}
    </section>
  );
}
