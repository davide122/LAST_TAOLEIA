import Link from "next/link";
import { ActionButton } from "@/features/admin/forms";
import { AuditDiff } from "@/features/admin/AuditDiff";
import { Badge, EmptyState, formatCalendarDate, formatDate, formatMoney, PageHeader, Panel } from "@/features/admin/ui";
import { requireAdminPage } from "@/server/auth/guard";
import { AuditId, canUndo, isNewActivity, isNewPayment, isPartnerOffer, listArchivedDrafts, listPendingReview } from "@/server/admin/review";
import { listDraftsToVerify } from "@/server/admin/publishing";
import { bulkApproveAction, publishArchivedDraftAction, reviewEntryAction } from "./actions";

const entities: Record<string, string> = {
  activity: "Attività", payment: "Pagamento", itinerary: "Itinerario",
  event: "Evento", offer: "Offerta", source: "Sorgente QR", feed: "Fonte notizie", closure: "Chiusura",
  keyword: "Parola chiave", category: "Categoria", admin: "Account backoffice",
};

export default async function ReviewPage({ searchParams }: PageProps<"/admin/review">) {
  await requireAdminPage("admin");
  const before = AuditId.safeParse((await searchParams).prima).data;
  const [{ entries, next }, archived, drafts] = await Promise.all([
    listPendingReview(before), before ? [] : listArchivedDrafts(), before ? [] : listDraftsToVerify(),
  ]);
  const groups = new Map<string, typeof entries>();
  for (const entry of entries) {
    const key = `${entry.entity}:${entry.entity_id}:${entry.entity === "category" ? entry.subject_key : ""}`;
    const group = groups.get(key) ?? [];
    group.push(entry);
    groups.set(key, group);
  }
  const bulkIds = entries.filter((entry) => entry.entity !== "payment").map((entry) => entry.id);

  return (
    <>
      <PageHeader title="Da controllare" subtitle="Modifiche dello staff e offerte dei partner in attesa di controllo." actions={bulkIds.length > 1 && (
        <ActionButton action={bulkApproveAction.bind(null, bulkIds)} variant="primary" size="md"
          confirm={`Approvare le ${bulkIds.length} modifiche di questa pagina? Le nuove attività commerciali saranno pubblicate se l’incasso è già verificato.`}>
          Approva {bulkIds.length} modifiche
        </ActionButton>
      )} />
      {bulkIds.length > 1 && entries.some(isNewPayment) && <p className="mb-4 text-sm text-lagoon-700">Verifica ogni pagamento singolarmente.</p>}
      {drafts.length > 0 && <div id="bozze-da-verificare" className="mb-6">
        <Panel title={`Schede in bozza da verificare (${drafts.length})`}>
          <p className="mb-3 text-sm text-lagoon-700">Non sono visibili ai visitatori e Taoleia non le usa. Apri la scheda, controlla che i dati siano veri e premi “Pubblica”.</p>
          <ul className="divide-y divide-lagoon-900/10">
            {drafts.map((draft) => <li key={draft.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
              <span className="min-w-0">
                <Link href={`/admin/activities/${draft.id}`} className="text-sm font-medium underline">{draft.name}</Link>
                {draft.category && <span className="ml-2 text-xs text-lagoon-700">{draft.category}</span>}
              </span>
              {draft.missing.length ? <span className="text-xs text-amber-900">Manca: {draft.missing.join(", ").toLowerCase()}</span>
                : <Badge tone="good">Pronta da pubblicare</Badge>}
            </li>)}
          </ul>
        </Panel>
      </div>}
      <div className="space-y-4">
        {!entries.length && <EmptyState title="Nessuna modifica da controllare" />}
        {[...groups.values()].map((group) => {
          const first = group[0];
          const title = [entities[first.entity] ?? first.entity, first.subject_name ?? `#${first.entity_id}`].join(" · ");
          const href = first.activity_id ? `/admin/activities/${first.activity_id}${first.entity === "payment" ? "#sponsorizzazione" : first.entity === "offer" ? "#offerte-esclusive" : first.entity === "closure" ? "#disponibilita" : ""}`
            : first.entity === "event" && first.subject_name ? `/admin/events/${first.entity_id}`
            : first.entity === "source" && first.subject_name ? `/admin/qr/${first.entity_id}`
            : first.entity === "itinerary" && first.subject_name ? `/admin/itineraries/${first.entity_id}` : null;
          return <Panel key={first.id} title={title} actions={href && <Link href={href} className="shrink-0 text-sm underline">Apri</Link>}>
            <ol className="divide-y divide-lagoon-900/10">
              {group.map((entry) => <li key={entry.id} className="space-y-2 py-3 first:pt-0 last:pb-0">
                <p className="text-sm"><strong>{entry.actor_name}</strong>{isPartnerOffer(entry) && " · Partner"} · {formatDate(entry.created_at)}</p>
                {isNewPayment(entry) && <p className="flex flex-wrap items-center gap-2 text-sm">
                  <Badge tone="warn">Pagamento da verificare</Badge>
                  {typeof entry.changes?.amount_cents === "number" && <strong>{formatMoney(entry.changes.amount_cents)}</strong>}
                  {typeof entry.changes?.paid_at === "string" && <span>Pagato il {formatCalendarDate(entry.changes.paid_at)}</span>}
                </p>}
                <AuditDiff entry={entry} />
                <div className="flex flex-wrap gap-2">
                  <ActionButton action={reviewEntryAction.bind(null, entry.id, "approve")} variant="primary"
                    confirm={isNewActivity(entry) ? "Pubblicare questa attività in guida? Si può solo se la scheda è completa." : isNewPayment(entry) ? "Verificare questo incasso e includerlo nei report?" : undefined}>
                    {isNewPayment(entry) ? "Verifica pagamento" : isNewActivity(entry) ? "Approva e pubblica" : isPartnerOffer(entry) ? "Approva offerta" : "Approva"}
                  </ActionButton>
                  {canUndo(entry) && <ActionButton action={reviewEntryAction.bind(null, entry.id, "undo")} variant="danger"
                    confirm={isNewActivity(entry) ? "Annullare la pubblicazione e conservare l’attività come bozza?" :
                      isNewPayment(entry) ? "Eliminare questo pagamento in attesa di verifica?" : isPartnerOffer(entry) ? "Rifiutare l’offerta del partner?" : "Ripristinare i valori precedenti di questa modifica?"}>
                    {isPartnerOffer(entry) ? "Rifiuta offerta" : "Annulla modifica"}
                  </ActionButton>}
                </div>
              </li>)}
            </ol>
          </Panel>;
        })}
      </div>
      {archived.length > 0 && <div id="bozze-archiviate" className="mt-6">
        <Panel title="Bozze archiviate">
          <ul className="divide-y divide-lagoon-900/10">
            {archived.map((draft) => <li key={draft.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
              <Link href={`/admin/activities/${draft.id}`} className="text-sm underline">{draft.name}</Link>
              <ActionButton action={publishArchivedDraftAction.bind(null, draft.id)} variant="primary"
                confirm={`Pubblicare “${draft.name}” in guida?`}>Approva e pubblica</ActionButton>
            </li>)}
          </ul>
        </Panel>
      </div>}
      {(before || next) && <nav aria-label="Pagine della revisione" className="mt-4 flex flex-wrap gap-4 text-sm">
        {before && <Link href="/admin/review" className="underline">Più recenti</Link>}
        {next && <Link href={`/admin/review?prima=${next}`} className="underline">Modifiche precedenti →</Link>}
      </nav>}
    </>
  );
}
