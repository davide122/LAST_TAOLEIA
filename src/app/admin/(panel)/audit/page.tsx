import Link from "next/link";
import { requireAdminPage } from "@/server/auth/guard";
import { AuditFilters, listAudit } from "@/server/admin/audit";
import { EmptyState, formatDate, inputClass, PageHeader } from "@/features/admin/ui";

const entities = { activity: "Attività", payment: "Pagamento", itinerary: "Itinerario", keyword: "Parola chiave", admin: "Account", partner_user: "Account partner" };
const actions = { create: "Creazione", update: "Modifica", delete: "Eliminazione" };

export default async function AuditPage({ searchParams }: { searchParams: Promise<Record<string, unknown>> }) {
  await requireAdminPage("admin");
  const filters = AuditFilters.parse(await searchParams);
  const rows = await listAudit(filters);
  const next = new URLSearchParams({
    entity: filters.entity ?? "", action: filters.action ?? "", who: filters.who, before: rows[49]?.id ?? "",
  });

  return (
    <>
      <PageHeader title="Registro modifiche" subtitle="Interventi registrati nel backoffice" />
      <form className="mb-5 flex flex-wrap items-end gap-3">
        <label className="grid gap-1 text-sm">Elemento
          <select className={inputClass} name="entity" defaultValue={filters.entity ?? ""}>
            <option value="">Tutti</option>
            {Object.entries(entities).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
          </select>
        </label>
        <label className="grid gap-1 text-sm">Intervento
          <select className={inputClass} name="action" defaultValue={filters.action ?? ""}>
            <option value="">Tutti</option>
            {Object.entries(actions).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
          </select>
        </label>
        <label className="grid gap-1 text-sm">Email operatore
          <input className={inputClass} type="email" name="who" defaultValue={filters.who} />
        </label>
        <button className="h-10 rounded-xl bg-lagoon-900 px-4 text-sm text-white">Filtra</button>
        <Link href="/admin/audit" className="self-center text-sm underline">Azzera</Link>
      </form>
      {rows.length ? (
        <div className="overflow-auto rounded-2xl bg-white">
          <table className="w-full text-left text-sm">
            <thead className="bg-sand-50"><tr>{["Data", "Operatore", "Intervento", "Elemento", "Dettaglio"].map((heading) => <th key={heading} className="p-3">{heading}</th>)}</tr></thead>
            <tbody className="divide-y divide-sand-100">
              {rows.slice(0, 50).map((row) => (
                <tr key={row.id}>
                  <td className="p-3">{formatDate(row.created_at)}</td>
                  <td className="p-3">{row.actor_email}</td>
                  <td className="p-3">{actions[row.action as keyof typeof actions]}</td>
                  <td className="p-3">{entities[row.entity as keyof typeof entities]} #{row.entity_id}</td>
                  <td className="p-3">{row.summary}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : <EmptyState title="Nessuna modifica trovata" />}
      {rows.length > 50 && <Link className="mt-4 inline-block underline" href={`/admin/audit?${next}`}>Modifiche precedenti →</Link>}
    </>
  );
}
