import { getAdminSession } from "@/server/auth/guard";
import { listAdmins } from "@/server/admin/people";
import { ActionButton } from "@/features/admin/forms";
import { Badge, formatDate, PageHeader, Panel } from "@/features/admin/ui";
import { ChangePasswordForm, NewAdminForm } from "./forms";
import { deleteAdminAction } from "./actions";

export default async function UsersPage() {
  const [admins, session] = await Promise.all([listAdmins(), getAdminSession()]);

  return (
    <>
      <PageHeader title="Amministratori" subtitle="Chi può entrare nel backoffice. La registrazione pubblica non esiste." />
      <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
        <Panel title={`${admins.length} amministratori`}>
          <ul className="divide-y divide-lagoon-900/5">
            {admins.map((a) => (
              <li key={a.id} className="flex items-center justify-between gap-3 py-3">
                <div>
                  <p className="font-medium">
                    {a.name ?? a.email} {a.id === session?.userId && <Badge>tu</Badge>}
                  </p>
                  <p className="text-sm text-lagoon-700/70">
                    {a.email}
                    {a.created_at && ` · dal ${formatDate(a.created_at)}`}
                  </p>
                </div>
                {a.id !== session?.userId && admins.length > 1 && (
                  <ActionButton action={deleteAdminAction.bind(null, a.id)} confirm={`Revocare l'accesso a ${a.email}?`} variant="danger">
                    Revoca
                  </ActionButton>
                )}
              </li>
            ))}
          </ul>
        </Panel>
        <div className="space-y-6">
          <Panel title="Nuovo amministratore">
            <NewAdminForm />
          </Panel>
          <Panel title="La tua password">
            <ChangePasswordForm />
          </Panel>
        </div>
      </div>
    </>
  );
}
