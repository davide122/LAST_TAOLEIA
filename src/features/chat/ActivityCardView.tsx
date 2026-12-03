"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useSheetGestures } from "./useSheetGestures";
import { AvailabilityBadge } from "../availability/AvailabilityBadge";
import { OFFER_REMAINING, STRINGS, type Lang } from "@/lib/i18n";
import { ShareButton } from "../sharing/ShareButton";
import { publicPath, publicSlug } from "@/lib/public-links";
import type { ActivityCard } from "@/lib/types";

type Props = {
  card: ActivityCard;
  shareLang?: Lang;
  guidePlaying: boolean;
  guideLoading: boolean;
  onToggleGuide: () => void;
  onBook: () => void;
};

const bookingButton = "rounded-full bg-terracotta-700 px-5 py-2.5 text-sm font-semibold text-white transition hover:brightness-90";

/**
 * In the chat: a compact, photo-first preview that does not push the
 * conversation away. "Discover" opens the full place sheet over the page.
 */
export function ActivityCardView(props: Props) {
  const { card } = props;
  const t = STRINGS[card.lang];
  const shareLang = props.shareLang ?? card.lang;
  const [open, setOpen] = useState(false);
  const cover = card.images[0];

  return (
    <>
      <article className="overflow-hidden rounded-3xl bg-sand-50 text-lagoon-900 shadow-xl shadow-black/25 animate-[cardIn_.45s_cubic-bezier(.2,.8,.2,1)]">
        <button type="button" onClick={() => setOpen(true)} className="group relative block aspect-[16/10] w-full overflow-hidden bg-lagoon-800 text-left">
          {cover ? (
            // eslint-disable-next-line @next/next/no-img-element -- partner images live on many domains
            <img src={cover.url} alt={cover.alt ?? card.name} className="absolute inset-0 size-full object-cover transition duration-700 group-hover:scale-105" />
          ) : (
            <span className="absolute inset-0 bg-gradient-to-br from-lagoon-700 to-lagoon-950" />
          )}
          <span className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/15 to-transparent" />
          <span className="absolute inset-x-0 bottom-0 p-4 text-sand-50">
            <span className="flex items-center gap-2">
              {card.category && (
                <span className="truncate text-[11px] font-semibold uppercase tracking-[0.18em] text-terracotta-400">
                  {firstCategory(card.category)}
                </span>
              )}
              {card.partner && <PartnerBadge label={t.partner} />}
            </span>
            <span className="block font-display text-2xl leading-tight drop-shadow">{card.name}</span>
          </span>
          {card.exclusiveOffers?.length ? (
            <span className="absolute left-3 top-3 rounded-full bg-terracotta-600 px-2.5 py-1 text-xs font-semibold text-white shadow">
              {t.exclusiveOffer}
            </span>
          ) : null}
          {card.images.length > 1 && (
            <span className="absolute right-3 top-3 rounded-full bg-black/45 px-2.5 py-1 text-xs text-white backdrop-blur">
              {card.images.length} {t.photo.toLowerCase()}
            </span>
          )}
        </button>

        <div className="space-y-3 p-4">
          <AvailabilityBadge availability={card.availability} lang={card.lang} />
          {card.description && <p className="line-clamp-2 text-[15px] leading-relaxed text-lagoon-800">{card.description}</p>}
          <div className="flex flex-wrap gap-2">
            {card.reservable && <button type="button" onClick={props.onBook} className={bookingButton}>{t.book}</button>}
            <button
              type="button"
              onClick={() => setOpen(true)}
              className="rounded-full bg-lagoon-900 px-5 py-2.5 text-sm font-medium text-sand-50 transition hover:bg-lagoon-800"
            >
              {t.discover}
            </button>
            <ShareButton path={publicPath("place", card.slug ?? publicSlug(card.id, card.name), shareLang)} title={card.name} lang={shareLang} />
            {card.audioGuideText && <GuideButton {...props} compact />}
            {card.mapsUrl && <ActionLink href={card.mapsUrl} label={t.directions} />}
          </div>
        </div>
      </article>
      {open && <PlaceSheet {...props} onClose={() => setOpen(false)} />}
    </>
  );
}

/** The full place, as a sheet rising over the page. Closes on backdrop, Escape or the close button. */
function PlaceSheet({ card, guidePlaying, guideLoading, onToggleGuide, onBook, onClose }: Props & { onClose: () => void }) {
  const t = STRINGS[card.lang];
  const [expanded, setExpanded] = useState(false);
  const [photo, setPhoto] = useState(0);
  const closeRef = useRef<HTMLButtonElement>(null);
  const galleryRef = useRef<HTMLDivElement>(null);
  const sheetRef = useRef<HTMLDivElement>(null);
  useSheetGestures(sheetRef, onClose, galleryRef);

  useEffect(() => {
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener("keydown", onKey);
    };
  }, [onClose]);

  const details: [string, string | null][] = [
    [t.hours, card.openingHours],
    [t.tickets, card.ticketInfo],
    [t.prices, card.prices],
    [t.specialties, card.specialties],
    [t.offers, card.offers],
    [t.menu, card.menu],
  ];
  // Kind-specific facts (era, visit length, beach services...) come first, already localized.
  const facts: [string, string][] = (card.facts ?? []).map((f) => [f.label, f.value]);
  const filled = [...facts, ...details.filter((d): d is [string, string] => Boolean(d[1]?.trim()))];
  const long = (card.description?.length ?? 0) > 280;

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center" role="dialog" aria-modal="true" aria-label={card.name}>
      <button type="button" aria-label={t.close} onClick={onClose} className="absolute inset-0 bg-lagoon-950/70 backdrop-blur-sm animate-[fadeIn_.25s_ease-out]" />
      <div ref={sheetRef} className="relative flex max-h-[92dvh] w-full max-w-xl flex-col overflow-hidden rounded-t-[2rem] bg-sand-50 text-lagoon-900 shadow-2xl animate-[sheetUp_.4s_cubic-bezier(.2,.8,.2,1)] sm:rounded-[2rem]">
        <div className="relative shrink-0">
          {card.images.length > 0 ? (
            <div
              ref={galleryRef}
              onScroll={(e) => {
                const el = e.currentTarget;
                setPhoto(Math.round(el.scrollLeft / el.clientWidth));
              }}
              className="scrollbar-none flex aspect-[4/3] snap-x snap-mandatory overflow-x-auto bg-lagoon-800 sm:aspect-[16/10]"
            >
              {card.images.map((img, i) => (
                // eslint-disable-next-line @next/next/no-img-element
                <img key={i} src={img.url} alt={img.alt ?? card.name} className="size-full shrink-0 snap-center object-cover" loading={i === 0 ? "eager" : "lazy"} />
              ))}
            </div>
          ) : (
            <div className="aspect-[16/7] bg-gradient-to-br from-lagoon-700 to-lagoon-950" />
          )}
          <span className="pointer-events-none absolute inset-x-0 top-0 h-20 bg-gradient-to-b from-black/40 to-transparent" />
          <span className="absolute left-1/2 top-2 h-1 w-10 -translate-x-1/2 rounded-full bg-white/70 sm:hidden" aria-hidden />
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            aria-label={t.close}
            className="absolute right-3 top-3 grid size-10 place-items-center rounded-full bg-black/45 text-white backdrop-blur transition hover:bg-black/65"
          >
            <svg viewBox="0 0 24 24" className="size-5 fill-none stroke-current stroke-2" aria-hidden>
              <path d="M6 6l12 12M18 6 6 18" strokeLinecap="round" />
            </svg>
          </button>
          {card.images.length > 1 && (
            <div className="absolute inset-x-0 bottom-3 flex justify-center gap-1.5" aria-hidden>
              {card.images.map((_, i) => (
                <span key={i} className={`h-1.5 rounded-full transition-all ${i === photo ? "w-5 bg-white" : "w-1.5 bg-white/60"}`} />
              ))}
            </div>
          )}
        </div>

        <div data-sheet-scroll className="min-h-0 flex-1 space-y-5 overflow-y-auto overscroll-contain p-5 pb-6">
          <header>
            <div className="flex items-center gap-2">
              {card.category && (
                <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-terracotta-600">{firstCategory(card.category)}</p>
              )}
              {card.partner && <PartnerBadge label={t.partner} dark />}
            </div>
            <h2 className="font-display text-3xl leading-tight">{card.name}</h2>
            <AvailabilityBadge availability={card.availability} lang={card.lang} />
            {card.address && <p className="mt-1 text-sm text-lagoon-700/80">{card.address}</p>}
          </header>

          {card.exclusiveOffers?.map((offer) => (
            <div key={offer.code} className="rounded-2xl border-2 border-dashed border-terracotta-600/50 bg-terracotta-500/10 p-4">
              <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-terracotta-600">{t.exclusiveOffer}</p>
              <p className="mt-1 text-lg font-semibold">{offer.title}</p>
              {offer.discountLabel && <p className="mt-1 text-sm font-semibold">{offer.discountLabel}</p>}
              {offer.description && <p className="mt-1 text-sm text-lagoon-800">{offer.description}</p>}
              <div className="mt-3 flex flex-wrap items-center gap-3">
                <span className="rounded-xl bg-lagoon-900 px-4 py-2 font-mono text-lg tracking-widest text-sand-50" aria-label={`${t.showCode}: ${offer.code}`}>
                  {offer.code}
                </span>
                <span className="text-xs text-lagoon-700">
                  {t.showCode} · {t.validUntil(new Intl.DateTimeFormat(card.lang, { day: "numeric", month: "long", timeZone: "Europe/Rome" }).format(new Date(offer.validTo)))}
                  {offer.remaining !== undefined && <> · {OFFER_REMAINING[card.lang](offer.remaining)}</>}
                </span>
              </div>
            </div>
          ))}

          {card.audioGuideText && (
            <GuideButton card={card} guidePlaying={guidePlaying} guideLoading={guideLoading} onToggleGuide={onToggleGuide} />
          )}

          {card.description && (
            <div>
              <p className={`whitespace-pre-line text-[15px] leading-relaxed text-lagoon-800 ${expanded || !long ? "" : "line-clamp-5"}`}>
                {card.description}
              </p>
              {long && (
                <button type="button" onClick={() => setExpanded(!expanded)} aria-expanded={expanded} className="mt-1 text-sm font-semibold text-terracotta-600 hover:underline">
                  {expanded ? t.readLess : t.readMore}
                </button>
              )}
            </div>
          )}

          {filled.length > 0 && (
            <dl className="grid gap-3 sm:grid-cols-2">
              {filled.map(([label, value], i) => (
                <div key={`${i}-${label}`} className="rounded-2xl bg-sand-100 px-4 py-3">
                  <dt className="text-[11px] font-semibold uppercase tracking-wider text-lagoon-700/70">{label}</dt>
                  <dd className="mt-0.5 whitespace-pre-line text-sm">{value}</dd>
                </div>
              ))}
            </dl>
          )}
        </div>

        {(card.reservable || card.mapsUrl || card.phone || card.website) && (
          <div className="flex shrink-0 flex-wrap gap-2 border-t border-lagoon-900/10 bg-sand-50/95 p-4 pb-[max(env(safe-area-inset-bottom),1rem)] backdrop-blur">
            {card.reservable && <button type="button" onClick={() => { onClose(); onBook(); }} className={`${bookingButton} grow`}>{t.book}</button>}
            {card.mapsUrl && <ActionLink href={card.mapsUrl} label={t.directions} primary={!card.reservable} grow />}
            {card.phone && <ActionLink href={`tel:${card.phone.replace(/\s+/g, "")}`} label={t.call} grow />}
            {card.website && <ActionLink href={card.website} label={t.website} grow />}
          </div>
        )}
      </div>
    </div>,
    document.body,
  );
}

/** Discreet disclosure of a paid placement (shown only when enabled in the backoffice settings). */
function PartnerBadge({ label, dark }: { label: string; dark?: boolean }) {
  return (
    <span
      className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider ${
        dark ? "bg-lagoon-900/10 text-lagoon-800" : "bg-white/20 text-white backdrop-blur"
      }`}
    >
      {label}
    </span>
  );
}

function GuideButton({ card, guidePlaying, guideLoading, onToggleGuide, compact }: Omit<Props, "onBook"> & { compact?: boolean }) {
  const t = STRINGS[card.lang];
  if (compact) {
    return (
      <button
        type="button"
        onClick={onToggleGuide}
        aria-label={guidePlaying ? t.stopGuide : t.playGuide}
        className="flex items-center gap-2 rounded-full border border-lagoon-900/15 px-4 py-2.5 text-sm font-medium transition hover:bg-lagoon-900/5"
      >
        <span className="grid size-5 place-items-center rounded-full bg-terracotta-500 text-white">
          {guideLoading ? <Spinner small /> : guidePlaying ? <PauseIcon small /> : <PlayIcon small />}
        </span>
        {guidePlaying ? t.stopGuide : t.playGuide}
      </button>
    );
  }
  return (
    <button
      type="button"
      onClick={onToggleGuide}
      className="flex w-full items-center gap-3 rounded-2xl bg-lagoon-900 px-4 py-3 text-left text-sand-50 transition hover:bg-lagoon-800"
    >
      <span className="grid size-10 shrink-0 place-items-center rounded-full bg-terracotta-500">
        {guideLoading ? <Spinner /> : guidePlaying ? <PauseIcon /> : <PlayIcon />}
      </span>
      <span className="font-medium">{guidePlaying ? t.stopGuide : t.playGuide}</span>
    </button>
  );
}

/** Production categories are free-form lists: show the first, most specific label. */
function firstCategory(category: string): string {
  return category.split(/\s*[,;|–-]\s*/)[0]?.trim() || category;
}

function ActionLink({ href, label, primary, grow }: { href: string; label: string; primary?: boolean; grow?: boolean }) {
  const external = href.startsWith("http");
  return (
    <a
      href={href}
      {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
      className={`rounded-full px-4 py-2.5 text-center text-sm font-medium transition ${grow ? "flex-1" : ""} ${
        primary
          ? "bg-terracotta-600 text-white hover:bg-terracotta-700"
          : "border border-lagoon-900/15 text-lagoon-900 hover:bg-lagoon-900/5"
      }`}
    >
      {label}
    </a>
  );
}

const PlayIcon = ({ small }: { small?: boolean }) => (
  <svg viewBox="0 0 24 24" className={`${small ? "size-3" : "size-4"} ml-0.5 fill-current`} aria-hidden>
    <path d="M8 5v14l11-7z" />
  </svg>
);
const PauseIcon = ({ small }: { small?: boolean }) => (
  <svg viewBox="0 0 24 24" className={`${small ? "size-3" : "size-4"} fill-current`} aria-hidden>
    <path d="M6 5h4v14H6zM14 5h4v14h-4z" />
  </svg>
);
export const Spinner = ({ small }: { small?: boolean }) => (
  <span className={`block ${small ? "size-3" : "size-4"} animate-spin rounded-full border-2 border-current border-t-transparent`} aria-hidden />
);
