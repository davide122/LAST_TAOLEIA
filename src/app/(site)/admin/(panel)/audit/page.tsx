import Link from "next/link";
import { requireAdminPage } from "@/server/auth/guard";
import { AuditFilters, listAudit } from "@/server/admin/audit";
import { AuditDiff } from "@/features/admin/AuditDiff";
import { Badge, EmptyState, formatDate, inputClass, PageHeader } from "@/features/admin/ui";

const entities = { activity: "Attività", payment: "Pagamento", itinerary: "Itinerario", keyword: "Parola chiave", category: "Categoria", admin: "Account", partner_user: "Account partner", event: "Evento", offer: "Offerta", source: "Sorgente QR", feed: "Fonte notizie", closure: "Chiusura", booking: "Prenotazione", outreach: "Contatto attività" };
const actions = { create: "Creazione", update: "Modifica", delete: "Eliminazione" };

export default async function AuditPage({ searchParams }: { searchParams: Promise<Record<string, unknown>> }) {
  await requireAdminPage("admin");
  const filters = AuditFilters.parse(await searchParams);
  const rows = await listAudit(filters, true);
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
        <ol className="space-y-3">
          {rows.slice(0, 50).map((row) => (
            <li key={row.id} className="grid gap-3 rounded-xl bg-white p-3 text-sm ring-1 ring-lagoon-900/5 md:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
              <div>
                <p className="font-semibold">{entities[row.entity as keyof typeof entities]} {row.entity_id > 0 ? `#${row.entity_id}` : row.subject_key}</p>
                <p className="break-all">{row.actor_name} · {formatDate(row.created_at)}</p>
                {row.actor_partner_id !== null && <Badge tone={row.reviewed_at ? "neutral" : "warn"}>
                  {row.review_decision === "undo" ? "Partner · rifiutata" : row.review_decision === "approve" ? "Partner · approvata" :
                    row.reviewed_at ? "Partner" : "Partner · da controllare"}
                </Badge>}
                {row.actor_role === "editor" && <Badge tone={row.reviewed_at ? "neutral" : "warn"}>
                  {row.review_decision === "undo" ? "Staff · annullata" : row.reviewed_at ? "Staff · approvata" : "Staff · da controllare"}
                </Badge>}
              </div>
              <AuditDiff entry={row} />
            </li>
          ))}
        </ol>
      ) : <EmptyState title="Nessuna modifica trovata" />}
      {rows.length > 50 && <Link className="mt-4 inline-block underline" href={`/admin/audit?${next}`}>Modifiche precedenti →</Link>}
    </>
  );
}
