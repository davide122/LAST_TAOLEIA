import { WEEKDAYS_IT } from "@/lib/availability";
import { OFFER_REMAINING } from "@/lib/i18n";
import { ActionButton } from "@/features/admin/forms";
import { OfferStatus } from "@/features/admin/OfferStatus";
import { OfferCreation } from "@/features/partner/OfferCreation";
import { AvailabilityPanel } from "@/features/admin/AvailabilityPanel";
import { availabilityOn, listClosures } from "@/server/availability/repository";
import { changePartnerOfferAction, removePartnerAvailabilityAction, savePartnerAvailabilityAction } from "./actions";
import { randomUUID } from "node:crypto";
import { PartnerOfferRedemption } from "@/features/partner/OfferRedemption";
import { listPartnerOffers } from "@/server/partner/offers";
import { notFound } from "next/navigation";
import { z } from "zod";
import { ButtonLink, formatCalendarDate, formatMoney, Panel } from "@/features/admin/ui";
import { BookingList } from "@/features/partner/BookingList";
import { PartnerLogout } from "@/features/partner/Logout";
import { WeeklyOpens } from "@/features/partner/WeeklyOpens";
import { BookingFilters } from "@/server/bookings/input";
import { listPartnerBookings } from "@/server/bookings/repository";
import { getPartnerPosition, getPartnerQuestions, getPartnerSponsorship, getPartnerStats, partnerPeriods } from "@/server/partner/dashboard";
import { requirePartnerPage } from "@/server/partner/guard";
import { getPartnerSettings } from "@/server/settings";
import { dateInRome } from "@/server/sponsorship/dates";

const periodChoice = z.enum(["7", "30", "90"]).catch("30").transform((value) => Number(value) as 7 | 30 | 90);
const percent = new Intl.NumberFormat("it-IT", { style: "percent", maximumFractionDigits: 1 });
const number = new Intl.NumberFormat("it-IT");

export default async function PartnerPage({ searchParams }: PageProps<"/partner">) {
  const session = await requirePartnerPage();
  const params = await searchParams;
  const period = periodChoice.parse(params.period);
  const filters = BookingFilters.parse(params);
  const today = dateInRome();
  const [stats, position, questions, sponsorship, settings, bookings, offers, closures, availability] = await Promise.all([
    getPartnerStats(session, period, today), getPartnerPosition(session, today), getPartnerQuestions(session),
    getPartnerSponsorship(session, today), getPartnerSettings(), listPartnerBookings(session, filters), listPartnerOffers(session),
    listClosures(session.activityId, today), availabilityOn([session.activityId], today),
  ]);
  if (!sponsorship) notFound();

  const chartLink = (days: number) => {
    const next = new URLSearchParams({ period: String(days) });
    for (const key of ["status", "from", "to"] as const) {
      if (filters[key]) next.set(key, filters[key]);
    }
    return `/partner?${next}#aperture`;
  };
  const variation = stats.current - stats.previous;

  return <main className="min-h-dvh bg-sand-100 text-lagoon-900">
    <header className="bg-lagoon-950 text-sand-50">
      <div className="mx-auto flex max-w-6xl items-start justify-between gap-6 px-5 py-9 sm:px-8 sm:py-12">
        <div className="min-w-0">
          <p className="text-sm font-semibold text-terracotta-300">Taoleia · Area partner</p>
          <h1 className="mt-3 break-words font-display text-3xl sm:text-5xl">{sponsorship.name}</h1>
          <p className="mt-2 text-sm text-sand-100">{session.name}</p>
        </div>
        <PartnerLogout />
      </div>
    </header>
    <div className="mx-auto max-w-6xl space-y-5 px-5 py-6 sm:px-8">
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1.65fr)_minmax(0,1fr)]">
        <div id="aperture" className="scroll-mt-6">
          <Panel title="Aperture della scheda" className="h-full">
            <nav aria-label="Periodo delle aperture" className="mb-4 flex flex-wrap gap-2">
              {partnerPeriods.map((days) => <ButtonLink key={days} href={chartLink(days)} size="sm" prefetch={false}
                variant={days === period ? "primary" : "ghost"} aria-current={days === period ? "true" : undefined}>
                {days} giorni
              </ButtonLink>)}
            </nav>
            <div className="flex flex-wrap items-end gap-x-5 gap-y-2">
              <p className="font-display text-5xl tabular-nums">{number.format(stats.current)}</p>
              <p className="pb-0.5 text-sm text-lagoon-700">
                {number.format(stats.previous)} nei {period} giorni precedenti
                <span className={`ml-2 font-semibold ${variation > 0 ? "text-emerald-700" : "text-lagoon-800"}`}>
                  ({variation > 0 && "+"}{number.format(variation)})
                </span>
              </p>
            </div>
            <p className="mt-2 text-sm text-lagoon-700">Ogni apertura corrisponde a una scheda mostrata da Taoleia in chat.</p>
            <WeeklyOpens weeks={stats.weeks} />
          </Panel>
        </div>
        <div className="grid gap-5">
          <Panel title="Visibilità nella tua categoria">
            {position ? <>
              <p className="font-display text-3xl">{position.rank}º <span className="text-lg text-lagoon-700">su {position.places} luoghi</span></p>
              <p className="mt-2 text-sm text-lagoon-700">{position.category} · Aperture negli ultimi 30 giorni. I luoghi con lo stesso numero di aperture condividono la posizione.</p>
              <p className="mt-3 text-sm text-lagoon-800">{position.share === null ? "Quota dei suggerimenti non ancora disponibile." :
                <><strong>{percent.format(position.share)}</strong> dei suggerimenti della categoria negli ultimi 30 giorni ha riguardato la tua scheda.</>}</p>
            </> : <p className="text-sm text-lagoon-700">La posizione sarà disponibile quando la scheda avrà una categoria.</p>}
          </Panel>
          <Panel title="Sponsorizzazione">
            {sponsorship.starts && sponsorship.ends ? <>
              <p className="font-display text-2xl">{sponsorship.plan || "Sponsorizzazione attiva"}</p>
              <p className="mt-2 text-sm text-lagoon-700">{formatCalendarDate(sponsorship.starts)} – {formatCalendarDate(sponsorship.ends)}</p>
              {sponsorship.amount_cents !== null && <p className="mt-1 text-sm font-medium">{formatMoney(sponsorship.amount_cents, sponsorship.currency ?? "EUR")}</p>}
            </> : <p className="text-sm text-lagoon-700">Nessun periodo attivo.</p>}
            {settings.renewalEmail ? <a href={`mailto:${encodeURIComponent(settings.renewalEmail)}`}
              className="mt-4 inline-block text-sm font-semibold text-terracotta-700 underline">Rinnova</a> : <p className="mt-4 text-sm text-lagoon-700">Contatta lo staff per il rinnovo.</p>}
          </Panel>
        </div>
      </div>
      <AvailabilityPanel closures={closures} today={today} availability={availability.get(session.activityId) ?? { status: "open" }}
        save={savePartnerAvailabilityAction} remove={removePartnerAvailabilityAction} />
      <BookingList filters={filters} rows={bookings} period={period} />
      <section id="offerte">
        <Panel title="Offerte esclusive">
          <details className="mb-4 rounded-xl border border-lagoon-900/10 p-4" open={!offers.length || undefined}>
            <summary className="mb-3 cursor-pointer text-sm font-semibold">Nuova offerta</summary>
            <OfferCreation />
          </details>
          {!offers.length && <p className="text-sm text-lagoon-700">Non hai ancora offerte.</p>}
          <ul className="divide-y divide-lagoon-900/10">
            {offers.map((offer) => <li key={offer.id} className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
              <div>
                <h3 className="flex flex-wrap items-center gap-2 font-semibold">{offer.title} <OfferStatus offer={offer} /></h3>
                {offer.discount_label && <p className="text-sm font-medium">{offer.discount_label}</p>}
                {offer.description && <p className="text-sm">{offer.description}</p>}
                <p className="text-sm">Codice <strong>{offer.code}</strong> · Dal {formatCalendarDate(offer.valid_from.slice(0, 10))} alle {offer.valid_from.slice(11)}
                  {" "}al {formatCalendarDate(offer.valid_to.slice(0, 10))} alle {offer.valid_to.slice(11)}</p>
                {offer.weekdays.length > 0 && <p className="text-sm">{offer.weekdays.map((day) => WEEKDAYS_IT[day - 1]).join(", ")}</p>}
                <p className="text-sm">{offer.redemptions} utilizzi registrati
                  {offer.remaining !== null && ` · ${OFFER_REMAINING.it(offer.remaining)}`}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {offer.redeemable && <PartnerOfferRedemption id={offer.id} key={offer.redemptions} requestKey={randomUUID()} />}
                {!offer.ended && !offer.expired && offer.review_status !== "rejected" && <>
                  <ActionButton action={changePartnerOfferAction.bind(null, offer.id, offer.active ? "pause" : "resume")}>
                    {offer.active ? "Metti in pausa" : "Riattiva"}
                  </ActionButton>
                  <ActionButton action={changePartnerOfferAction.bind(null, offer.id, "end")} variant="danger"
                    confirm="Terminare definitivamente questa offerta?">Termina</ActionButton>
                </>}
              </div>
            </li>)}
          </ul>
        </Panel>
      </section>
      <Panel title="Cosa chiedono i visitatori">
        {questions.length ? <>
          <p className="mb-3 text-sm text-lagoon-700">Ultime domande prima dell’apertura della scheda. Le parti oscurate sono indicate con «…».</p>
          <ol className="grid gap-2 sm:grid-cols-2">
            {questions.map((question, index) => <li key={index} className="rounded-xl bg-sand-50 px-4 py-3 text-sm">{question || "…"}</li>)}
          </ol>
        </> : <p className="text-sm text-lagoon-700">Non ci sono ancora domande associate alla tua scheda.</p>}
      </Panel>
    </div>
  </main>;
}
