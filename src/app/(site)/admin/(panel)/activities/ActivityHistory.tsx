import Link from "next/link";
import { AuditDiff } from "@/features/admin/AuditDiff";
import { ActionButton } from "@/features/admin/forms";
import { Badge, EmptyState, formatDate, Panel } from "@/features/admin/ui";
import { canRestoreActivityText, type activityHistory } from "@/server/admin/review";
import { restoreActivityTextAction } from "../review/actions";

export function ActivityHistory({ activityId, history, older }: {
  activityId: number;
  history: Awaited<ReturnType<typeof activityHistory>>;
  older: boolean;
}) {
  const { entries, next } = history;
  return (
    <div id="cronologia" className="scroll-mt-4">
      <Panel title="Cronologia">
        {!entries.length && <EmptyState title="Nessuna modifica registrata" />}
        <ol className="divide-y divide-lagoon-900/10">
          {entries.map((entry) => <li key={entry.id} className="space-y-2 py-3 first:pt-0 last:pb-0">
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <strong>{entry.actor_name}</strong>
              {entry.actor_role && <Badge>{entry.actor_role === "editor" ? "Staff" : "Amministratore"}</Badge>}
              <time dateTime={new Date(entry.created_at).toISOString()}>{formatDate(entry.created_at)}</time>
            </div>
            <AuditDiff entry={entry} />
            {canRestoreActivityText(entry) && <ActionButton action={restoreActivityTextAction.bind(null, activityId, entry.id)}
              leavesPage confirm="Ripristinare i testi precedenti di questa modifica? I valori attuali di questi campi saranno sostituiti.">
              Ripristina questa versione dei campi
            </ActionButton>}
          </li>)}
        </ol>
        {(older || next) && <nav aria-label="Pagine della cronologia" className="mt-4 flex flex-wrap gap-4 text-sm">
          {older && <Link href={`/admin/activities/${activityId}#cronologia`} className="underline">Più recenti</Link>}
          {next && <Link href={`/admin/activities/${activityId}?cronologiaPrima=${next}#cronologia`} className="underline">Modifiche precedenti →</Link>}
        </nav>}
      </Panel>
    </div>
  );
}
