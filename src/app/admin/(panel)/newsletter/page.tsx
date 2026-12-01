import { requireAdminPage } from "@/server/auth/guard";
import { listSubscribers } from "@/server/admin/people";
import { ActionButton } from "@/features/admin/forms";
import { Badge, ButtonLink, EmptyState, formatDate, PageHeader } from "@/features/admin/ui";
import { deleteSubscriberAction } from "./actions";

export default async function NewsletterPage() {
  const { role } = await requireAdminPage();
  const subscribers = await listSubscribers();
  const verified = subscribers.filter((s) => s.is_verified).length;

  return (
    <>
      <PageHeader
        title="Newsletter"
        subtitle={`${verified} confermati su ${subscribers.length} iscritti`}
        actions={<ButtonLink href="/api/admin/newsletter/export" prefetch={false} variant="ghost">Esporta CSV (confermati)</ButtonLink>}
      />
      {subscribers.length === 0 ? (
        <EmptyState title="Nessun iscritto" />
      ) : (
        <ul className="grid gap-3 md:gap-0 md:divide-y md:divide-lagoon-900/10 md:rounded-2xl md:bg-white">
          {subscribers.map((subscriber) => (
            <li key={subscriber.id} className="grid min-w-0 items-center gap-2 rounded-xl bg-white p-3 text-sm
              ring-1 ring-lagoon-900/5 md:grid-cols-[minmax(0,2fr)_1fr_0.5fr_1fr_auto] md:rounded-none md:ring-0">
              <strong className="[overflow-wrap:anywhere]">{subscriber.email}</strong>
              <span>{subscriber.is_verified ? <Badge tone="good">Confermato</Badge> : <Badge tone="warn">In attesa</Badge>}</span>
              <span><span className="sr-only">Lingua </span>{subscriber.language?.toUpperCase() ?? "—"}</span>
              <span className="text-lagoon-700"><span className="sr-only">Iscritto il </span>{formatDate(subscriber.created_at)}</span>
              {role === "admin" && <ActionButton action={deleteSubscriberAction.bind(null, subscriber.id)}
                confirm={`Rimuovere ${subscriber.email} dalla newsletter?`} variant="danger" successMessage="Iscrizione rimossa.">
                Rimuovi
              </ActionButton>}
            </li>
          ))}
        </ul>

      )}
    </>
  );
}
