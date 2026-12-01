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
        <div className="overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-lagoon-900/5">
          <table className="w-full text-sm">
            <thead className="bg-sand-50 text-left text-xs uppercase tracking-wider text-lagoon-700/70">
              <tr>
                <th className="px-4 py-3">Email</th>
                <th className="px-4 py-3">Stato</th>
                <th className="hidden px-4 py-3 sm:table-cell">Lingua</th>
                <th className="hidden px-4 py-3 md:table-cell">Iscritto</th>
                <th className="px-4 py-3"><span className="sr-only">Azioni</span></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-lagoon-900/5">
              {subscribers.map((s) => (
                <tr key={s.id}>
                  <td className="px-4 py-3">{s.email}</td>
                  <td className="px-4 py-3">{s.is_verified ? <Badge tone="good">confermato</Badge> : <Badge tone="warn">in attesa</Badge>}</td>
                  <td className="hidden px-4 py-3 sm:table-cell">{s.language?.toUpperCase() ?? "—"}</td>
                  <td className="hidden px-4 py-3 text-lagoon-700/70 md:table-cell">{formatDate(s.created_at)}</td>
                  <td className="px-4 py-3 text-right">
                    {role === "admin" && <ActionButton action={deleteSubscriberAction.bind(null, s.id)} confirm={`Rimuovere ${s.email}? (diritto all'oblio)`} variant="danger">
                      Rimuovi
                    </ActionButton>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
