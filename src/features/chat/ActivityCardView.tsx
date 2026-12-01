"use client";

import { useState } from "react";
import { STRINGS } from "@/lib/i18n";
import type { ActivityCard } from "@/lib/types";

type Props = {
  card: ActivityCard;
  guidePlaying: boolean;
  guideLoading: boolean;
  onToggleGuide: () => void;
};

export function ActivityCardView({ card, guidePlaying, guideLoading, onToggleGuide }: Props) {
  const t = STRINGS[card.lang];
  const [index, setIndex] = useState(0);
  const [expanded, setExpanded] = useState(false);
  const image = card.images[index];
  const many = card.images.length > 1;

  const details: [string, string | null][] = [
    [t.hours, card.openingHours],
    [t.tickets, card.ticketInfo],
    [t.prices, card.prices],
    [t.specialties, card.specialties],
    [t.offers, card.offers],
    [t.menu, card.menu],
  ];
  const filled = details.filter((d): d is [string, string] => Boolean(d[1]?.trim()));

  return (
    <article className="overflow-hidden rounded-3xl bg-sand-50 text-lagoon-900 shadow-xl shadow-black/20">
      {image && (
        <div className="relative aspect-[16/10] bg-sand-200">
          {/* eslint-disable-next-line @next/next/no-img-element -- images are hosted on arbitrary partner domains */}
          <img src={image.url} alt={image.alt ?? card.name} className="size-full object-cover" loading="lazy" />
          {many && (
            <>
              <CarouselButton side="left" onClick={() => setIndex((index - 1 + card.images.length) % card.images.length)} />
              <CarouselButton side="right" onClick={() => setIndex((index + 1) % card.images.length)} />
              <div className="absolute inset-x-0 bottom-2 flex justify-center gap-1.5">
                {card.images.map((_, i) => (
                  <span key={i} className={`h-1.5 rounded-full transition-all ${i === index ? "w-4 bg-white" : "w-1.5 bg-white/60"}`} />
                ))}
              </div>
            </>
          )}
        </div>
      )}

      <div className="space-y-4 p-5">
        <header>
          {card.category && (
            <p className="text-xs font-semibold uppercase tracking-widest text-terracotta-600">{card.category}</p>
          )}
          <h3 className="font-display text-2xl leading-tight">{card.name}</h3>
          {card.address && <p className="mt-1 text-sm text-lagoon-700/80">{card.address}</p>}
        </header>

        {card.description && (
          <div>
            <p className={`text-[15px] leading-relaxed text-lagoon-800 ${expanded ? "" : "line-clamp-4"}`}>{card.description}</p>
            {card.description.length > 220 && (
              <button
                type="button"
                onClick={() => setExpanded(!expanded)}
                className="mt-1 text-sm font-medium text-terracotta-600 hover:underline"
              >
                {expanded ? "−" : "+"}
              </button>
            )}
          </div>
        )}

        {card.audioGuideText && (
          <button
            type="button"
            onClick={onToggleGuide}
            className="flex w-full items-center gap-3 rounded-2xl bg-lagoon-900 px-4 py-3 text-left text-sand-50 transition hover:bg-lagoon-800"
          >
            <span className="grid size-9 shrink-0 place-items-center rounded-full bg-terracotta-500">
              {guideLoading ? <Spinner /> : guidePlaying ? <PauseIcon /> : <PlayIcon />}
            </span>
            <span className="text-sm font-medium">{guidePlaying ? t.stopGuide : t.playGuide}</span>
          </button>
        )}

        {filled.length > 0 && (
          <dl className="grid gap-3">
            {filled.map(([label, value]) => (
              <div key={label} className="rounded-2xl bg-sand-100 px-4 py-3">
                <dt className="text-[11px] font-semibold uppercase tracking-wider text-lagoon-700/70">{label}</dt>
                <dd className="mt-0.5 whitespace-pre-line text-sm">{value}</dd>
              </div>
            ))}
          </dl>
        )}

        <div className="flex flex-wrap gap-2 pt-1">
          {card.mapsUrl && <ActionLink href={card.mapsUrl} label={t.openInMaps} primary />}
          {card.phone && <ActionLink href={`tel:${card.phone.replace(/\s+/g, "")}`} label={t.call} />}
          {card.website && <ActionLink href={card.website} label={t.website} />}
        </div>
      </div>
    </article>
  );
}

function ActionLink({ href, label, primary }: { href: string; label: string; primary?: boolean }) {
  const external = href.startsWith("http");
  return (
    <a
      href={href}
      {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
      className={`rounded-full px-4 py-2 text-sm font-medium transition ${
        primary
          ? "bg-terracotta-500 text-white hover:bg-terracotta-600"
          : "border border-lagoon-900/15 text-lagoon-900 hover:bg-lagoon-900/5"
      }`}
    >
      {label}
    </a>
  );
}

function CarouselButton({ side, onClick }: { side: "left" | "right"; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={side === "left" ? "←" : "→"}
      className={`absolute top-1/2 grid size-9 -translate-y-1/2 place-items-center rounded-full bg-black/40 text-white backdrop-blur transition hover:bg-black/60 ${
        side === "left" ? "left-3" : "right-3"
      }`}
    >
      {side === "left" ? "‹" : "›"}
    </button>
  );
}

const PlayIcon = () => (
  <svg viewBox="0 0 24 24" className="ml-0.5 size-4 fill-current" aria-hidden>
    <path d="M8 5v14l11-7z" />
  </svg>
);
const PauseIcon = () => (
  <svg viewBox="0 0 24 24" className="size-4 fill-current" aria-hidden>
    <path d="M6 5h4v14H6zM14 5h4v14h-4z" />
  </svg>
);
export const Spinner = () => (
  <span className="block size-4 animate-spin rounded-full border-2 border-current border-t-transparent" aria-hidden />
);
