import Link from "next/link";
import { SourceStats } from "@/features/admin/SourceStats";
import { countNewLeads } from "@/server/admin/leads";
import { listSourceStats } from "@/server/admin/sources";
import { LANGUAGE_NAMES, isLang } from "@/lib/i18n";
import {
  conversationsPerDay,
  getOverview,
  getTodayOverview,
  languagesSplit,
  topCards,
  topTerms,
  unansweredHints,
} from "@/server/admin/insights";
import { ButtonLink, EmptyState, formatCalendarDate, formatDate, formatMoney, PageHeader, Panel } from "@/features/admin/ui";
import { getSponsorshipOverview } from "@/server/admin/sponsorship";
import { requireAdminPage } from "@/server/auth/guard";
import { countPendingReview } from "@/server/admin/review";
import { dateInRome } from "@/server/sponsorship/dates";

export default async function Overview() {
  const { role } = await requireAdminPage();
  const today = dateInRome();
  const [overview, perDay, langs, cards, terms, gaps, sponsorship, daily, reviewCount, newLeads, sources] = await Promise.all([
    getOverview(),
    conversationsPerDay(30),
    languagesSplit(),
    topCards(8),
    topTerms(24),
    unansweredHints(8),
    role === "admin" ? getSponsorshipOverview(today) : null,
    getTodayOverview(today, role === "admin"),
    role === "admin" ? countPendingReview() : null,
    role === "admin" ? countNewLeads() : null,
    listSourceStats(),
  ]);

  const max = Math.max(1, ...perDay.map((d) => d.count));
  const langTotal = langs.reduce((s, l) => s + l.count, 0) || 1;

  return (
    <>
      <PageHeader title="Panoramica" actions={<>
        <ButtonLink href="/admin/activities/new" variant="accent">Nuova attività</ButtonLink>
        <ButtonLink href="/admin/activities?completeness=incomplete" variant="ghost">Schede da completare</ButtonLink>
        <ButtonLink href="/admin/itineraries/new" variant="ghost">Nuovo itinerario</ButtonLink>
      </>} />

      <h2 className="mb-2 text-lg font-semibold">Oggi · {formatCalendarDate(today)}</h2>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 2xl:grid-cols-5">
        <Stat label="Conversazioni oggi" value={daily?.conversations ?? 0} href="/admin/conversations" />
        <Stat label="Schede aperte oggi" value={daily?.cards ?? 0} />
        {daily?.bookings != null && <Stat label="Prenotazioni in attesa" value={daily.bookings} href="/admin/bookings?status=pending" />}
        {newLeads !== null && <Stat label="Nuove richieste attività" value={newLeads} href="/admin/leads?status=new" />}
        {reviewCount !== null && <Stat label="Modifiche dello staff da controllare" value={reviewCount} href="/admin/review" />}
        {sponsorship && <Stat label="Sponsorizzazioni in scadenza" value={sponsorship.expiring.length}
          href="/admin/activities?sponsorship=expiring&sort=sponsorship" />}
      </div>

      <h2 className="mb-2 mt-7 text-lg font-semibold">Ultimi 30 giorni</h2>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 2xl:grid-cols-5">
        <Stat label="Conversazioni" value={overview.conversations30d} />
        <Stat label="Domande dei visitatori" value={overview.messages30d} />
        <Stat label="Schede aperte" value={overview.cardsOpened30d} />
        <Stat label="Attività in guida" value={overview.activities} />
        <Stat label="Iscritti confermati" value={overview.subscribers} />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <Panel title="Accessi da QR negli ultimi 30 giorni" className="lg:col-span-3"
          actions={<Link className="text-sm underline" href="/admin/qr">Gestisci sorgenti</Link>}>
          <SourceStats sources={sources} />
        </Panel>
        {sponsorship && <>
        <Panel title="Sponsorizzazioni" className="lg:col-span-2">
          <dl className="grid gap-5 sm:grid-cols-3">
            <div>
              <dt className="text-sm text-lagoon-700/70">Incassi del mese</dt>
              <dd className="mt-1 font-display text-2xl tabular-nums">{formatMoney(sponsorship.monthCents)}</dd>
            </div>
            <div>
              <dt className="text-sm text-lagoon-700/70">Incassi dell’anno</dt>
              <dd className="mt-1 font-display text-2xl tabular-nums">{formatMoney(sponsorship.yearCents)}</dd>
            </div>
            <div>
              <dt className="text-sm text-lagoon-700/70">Sponsor attivi</dt>
              <dd className="mt-1 font-display text-2xl tabular-nums">{sponsorship.activeCount.toLocaleString("it-IT")}</dd>
            </div>
          </dl>
        </Panel>

        <Panel title="In scadenza nei prossimi 30 giorni">
          {sponsorship.expiring.length === 0 ? (
            <p className="text-sm text-lagoon-700/70">Nessuna sponsorizzazione in scadenza.</p>
          ) : (
            <ul className="space-y-2 text-sm">
              {sponsorship.expiring.map((activity) => (
                <li key={activity.id} className="flex items-start justify-between gap-3">
                  <Link href={`/admin/activities/${activity.id}#sponsorizzazione`} className="hover:underline">{activity.name}</Link>
                  <span className="shrink-0 text-lagoon-700/70">{formatCalendarDate(activity.active_until)}</span>
                </li>
              ))}
            </ul>
          )}
        </Panel>

        </>}
        <Panel title="Conversazioni al giorno" className="lg:col-span-2">
          {perDay.length === 0 ? (
            <EmptyState title="Nessun dato ancora" />
          ) : (
            <figure>
              <div className="flex h-44 items-end gap-1" role="img" aria-label="Conversazioni al giorno negli ultimi 30 giorni">
                {perDay.map((d) => (
                  <div key={d.day} className="group relative flex-1" title={`${d.day}: ${d.count}`}>
                    <div
                      className="rounded-t bg-terracotta-500/80 transition group-hover:bg-terracotta-600"
                      style={{ height: `${Math.max(2, (d.count / max) * 176)}px` }}
                    />
                  </div>
                ))}
              </div>
              <figcaption className="mt-2 flex justify-between text-xs text-lagoon-700/60">
                <span>{perDay[0]?.day}</span>
                <span>massimo {max} al giorno</span>
                <span>{perDay[perDay.length - 1]?.day}</span>
              </figcaption>
            </figure>
          )}
        </Panel>

        <Panel title="Lingue">
          {langs.length === 0 ? (
            <EmptyState title="Nessun dato ancora" />
          ) : (
            <ul className="space-y-3">
              {langs.map((l) => (
                <li key={l.language}>
                  <div className="flex justify-between text-sm">
                    <span>{isLang(l.language) ? LANGUAGE_NAMES[l.language] : l.language}</span>
                    <span className="tabular-nums text-lagoon-700/70">{Math.round((l.count / langTotal) * 100)}%</span>
                  </div>
                  <div className="mt-1 h-2 rounded-full bg-lagoon-900/5">
                    <div className="h-2 rounded-full bg-lagoon-700" style={{ width: `${(l.count / langTotal) * 100}%` }} />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <Panel title="Schede più aperte">
          {cards.length === 0 ? (
            <EmptyState title="Nessuna scheda aperta" />
          ) : (
            <ol className="space-y-2 text-sm">
              {cards.map((c, i) => (
                <li key={c.id} className="flex items-center gap-3">
                  <span className="w-5 text-right tabular-nums text-lagoon-700/50">{i + 1}</span>
                  <Link href={`/admin/activities/${c.id}`} className="flex-1 truncate hover:underline">
                    {c.name}
                  </Link>
                  <span className="tabular-nums text-lagoon-700/70">{c.count}</span>
                </li>
              ))}
            </ol>
          )}
        </Panel>

        <Panel title="Di cosa chiedono">
          {terms.length === 0 ? (
            <EmptyState title="Nessuna domanda ancora" />
          ) : (
            <ul className="flex flex-wrap gap-2">
              {terms.map((t) => (
                <li key={t.term} className="rounded-full bg-sand-100 px-3 py-1 text-sm">
                  {t.term} <span className="text-lagoon-700/50">{t.count}</span>
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <Panel title="Senza risposta" actions={<span className="text-xs text-lagoon-700/50">contenuti da aggiungere</span>}>
          {gaps.length === 0 ? (
            <EmptyState title="Nessuna lacuna rilevata" />
          ) : (
            <ul className="space-y-2 text-sm">
              {gaps.map((g, i) => (
                <li key={i} className="border-b border-lagoon-900/5 pb-2 last:border-0">
                  <p>{g.question}</p>
                  <p className="text-xs text-lagoon-700/50">{formatDate(g.at)}</p>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>
    </>
  );
}

function Stat({ label, value, href }: { label: string; value: number; href?: string }) {
  const style = "block rounded-2xl bg-white p-3 shadow-sm ring-1 ring-lagoon-900/5 sm:p-5";
  const content = <>
    <p className="text-sm text-lagoon-700/80">{label}</p>
    <p className="mt-1 font-display text-2xl tabular-nums sm:text-3xl">{value.toLocaleString("it-IT")}</p>
  </>;
  return href ? <Link href={href} className={`${style} hover:ring-terracotta-400`}>{content}</Link>
    : <div className={style}>{content}</div>;
}
