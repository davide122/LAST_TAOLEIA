import Link from "next/link";
import { ActionButton } from "@/features/admin/forms";
import { Badge, EmptyState, formatDate, PageHeader, Panel } from "@/features/admin/ui";
import { countFeedItems, FeedFilter, listFeedItems, listFeedSources } from "@/server/admin/feeds";
import { requireAdminPage } from "@/server/auth/guard";
import { dismissFeedItemAction, runFeedsNowAction, toggleFeedSourceAction } from "./actions";
import { FeedSourceForm } from "./FeedSourceForm";

export const maxDuration = 300;

const KIND = { event: ["Evento", "good"], notice: ["Avviso utile", "warn"], other: ["Notizia", "neutral"] } as const;
const TABS = [["all", "Tutto"], ["event", "Eventi"], ["notice", "Avvisi utili"]] as const;

export default async function FeedsPage({ searchParams }: PageProps<"/admin/feeds">) {
  const session = await requireAdminPage();
  const filter = FeedFilter.parse((await searchParams).show);
  const [items, counts, sources] = await Promise.all([listFeedItems(filter), countFeedItems(), listFeedSources()]);
  const count = (kind: string) => kind === "all"
    ? counts.reduce((n, c) => n + c.count, 0) : counts.find((c) => c.kind === kind)?.count ?? 0;

  return <>
    <PageHeader
      title="Rassegna stampa"
      subtitle="Ogni mattina Taoleia legge i giornali locali e gli enti culturali. Gli eventi trovati finiscono in agenda come bozza: li pubblichi tu dopo un controllo."
      actions={<ActionButton action={runFeedsNowAction} variant="accent" size="md" pendingLabel="Lettura in corso…">Aggiorna ora</ActionButton>}
    />
    <nav className="mb-4 flex flex-wrap gap-2" aria-label="Filtra la rassegna">
      {TABS.map(([key, label]) => <Link key={key} href={key === "all" ? "/admin/feeds" : `/admin/feeds?show=${key}`}
        aria-current={filter === key ? "page" : undefined}
        className={`rounded-full px-4 py-1.5 text-sm ring-1 ring-lagoon-900/15 ${filter === key ? "bg-lagoon-900 text-sand-50" : "bg-white hover:bg-sand-50"}`}>
        {label} <span className="tabular-nums opacity-70">{count(key)}</span>
      </Link>)}
    </nav>

    <div className="space-y-5">
      <Panel>
        {!items.length && <EmptyState title="Ancora nessun articolo">Premi “Aggiorna ora” oppure aspetta il giro automatico di domattina.</EmptyState>}
        <ul className="divide-y divide-lagoon-900/10">
          {items.map((item) => {
            const [label, tone] = KIND[item.kind];
            return <li key={item.id} className="flex flex-wrap items-start justify-between gap-3 py-3 first:pt-0 last:pb-0">
              <div className="min-w-0 flex-1">
                <p className="text-xs text-lagoon-700">{item.source_name} · {formatDate(item.published_at ?? item.fetched_at)}</p>
                <a href={item.url} target="_blank" rel="noopener noreferrer" className="font-semibold hover:underline">{item.title} ↗</a>
                {item.summary && <p className="mt-0.5 text-sm text-lagoon-700">{item.summary}</p>}
                {item.event_id && <p className="mt-1 text-sm">
                  <Link href={`/admin/events/${item.event_id}`} className="font-medium text-terracotta-600 hover:underline">
                    {item.event_published ? "Evento pubblicato" : "Bozza in agenda: controlla e pubblica"} →
                  </Link>
                  {item.event_starts_at && <span className="text-lagoon-700"> · {formatDate(item.event_starts_at)}</span>}
                </p>}
              </div>
              <div className="flex items-center gap-2">
                <Badge tone={tone}>{label}</Badge>
                <ActionButton action={dismissFeedItemAction.bind(null, item.id)} pendingLabel="…">Nascondi</ActionButton>
              </div>
            </li>;
          })}
        </ul>
      </Panel>

      <Panel title="Fonti">
        <ul className="divide-y divide-lagoon-900/10">
          {sources.map((s) => <li key={s.id} className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
            <div className="min-w-0">
              <p className="font-semibold">{s.name} {!s.enabled && <Badge tone="warn">Sospesa</Badge>}</p>
              <p className="truncate text-xs text-lagoon-700">{s.url}{s.needs_keyword ? " · solo articoli su Taormina" : ""}</p>
              <p className="text-xs text-lagoon-700">
                {s.last_fetched_at ? `Ultima lettura ${formatDate(s.last_fetched_at)}: ${s.last_status}` : "Mai letta"} · {s.items} articoli
              </p>
            </div>
            {session.role === "admin" && <ActionButton action={toggleFeedSourceAction.bind(null, s.id, !s.enabled)}>
              {s.enabled ? "Sospendi" : "Riattiva"}
            </ActionButton>}
          </li>)}
        </ul>
      </Panel>

      {session.role === "admin" && <Panel title="Aggiungi una fonte"><FeedSourceForm /></Panel>}

      <Panel title="Regole che rispettiamo">
        <ul className="list-disc space-y-1 pl-5 text-sm text-lagoon-700">
          <li>Leggiamo solo feed RSS pubblici, che le testate offrono apposta per essere ripresi, e solo se il loro robots.txt lo consente.</li>
          <li>Un passaggio al giorno, con un nome riconoscibile (TaoleiaBot) e le pause richieste dal sito.</li>
          <li>Conserviamo solo titolo, data, link e una riga di riassunto scritta da noi. Testi e foto degli articoli non vengono copiati né mostrati ai visitatori.</li>
          <li>Gli eventi restano in bozza finché qualcuno dello staff non li controlla: date e orari vanno sempre verificati sulla fonte.</li>
        </ul>
      </Panel>
    </div>
  </>;
}
