import Link from "next/link";
import { requireAdminPage } from "@/server/auth/guard";
import { EntityId } from "@/server/admin/validation";
import { LeadFilters, leadStatusLabels, listAdminLeads, wonLeadPrefill } from "@/server/admin/leads";
import { ActionButton } from "@/features/admin/forms";
import { Badge, ButtonLink, EmptyState, formatDate, inputClass, PageHeader, Panel } from "@/features/admin/ui";
import { LeadNotes } from "./LeadNotes";
import { updateLeadAction } from "./actions";

export default async function LeadsPage({ searchParams }: PageProps<"/admin/leads">) {
  await requireAdminPage("admin");
  const params = await searchParams;
  const filters = LeadFilters.parse(params);
  const wonId = typeof params.acquisita === "string" ? EntityId.safeParse(Number(params.acquisita)).data : undefined;
  const [rows, won] = await Promise.all([listAdminLeads(filters), wonId ? wonLeadPrefill(wonId) : undefined]);
  const pageLink = (page: number) => `/admin/leads?${new URLSearchParams({ q: filters.q, status: filters.status ?? "", page: String(page) })}`;
  return <>
    <PageHeader title="Richieste attività" />
    {won && <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-emerald-50 p-4">
      <p className="font-semibold">{won.name} · Richiesta acquisita</p>
      <ButtonLink href={`/admin/activities/new?lead=${wonId}`} variant="accent">Crea attività</ButtonLink>
    </div>}
    <form className="mb-5 flex flex-wrap items-end gap-3" role="search">
      <label className="grid gap-1 text-sm">Cerca
        <input className={inputClass} name="q" defaultValue={filters.q} maxLength={200} placeholder="Attività, contatto o email" />
      </label>
      <label className="grid gap-1 text-sm">Stato
        <select className={inputClass} name="status" defaultValue={filters.status ?? ""}>
          <option value="">Tutti gli stati</option>
          {Object.entries(leadStatusLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
      </label>
      <button className="h-10 rounded-xl bg-lagoon-900 px-4 text-sm text-white">Filtra</button>
    </form>
    <div className="space-y-4">
      {!rows.length && <EmptyState title="Nessuna richiesta trovata" />}
      {rows.slice(0, 50).map((lead) => <Panel key={lead.id} title={lead.business_name}
        actions={<Badge tone={lead.status === "new" ? "warn" : "neutral"}>{leadStatusLabels[lead.status]}</Badge>}>
        <div className="grid gap-4 md:grid-cols-2">
          <div className="min-w-0 space-y-3 text-sm">
            <p>{lead.contact_name} · {formatDate(lead.created_at)}</p>
            <p className="break-words"><a className="underline" href={`mailto:${encodeURIComponent(lead.email)}`}>{lead.email}</a>
              {lead.phone && <> · {lead.phone}</>}</p>
            {lead.business_type && <p>Tipo richiesto · {businessLabel(lead.business_type)}</p>}
            {lead.message && <p className="whitespace-pre-wrap break-words">{lead.message}</p>}
          </div>
          <LeadNotes key={lead.notes ?? ""} id={lead.id} notes={lead.notes} />
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          {lead.status !== "contacted" && <ActionButton action={updateLeadAction.bind(null, lead.id, { status: "contacted" })}>Segna come contattata</ActionButton>}
          {lead.status !== "won" && <ActionButton action={updateLeadAction.bind(null, lead.id, { status: "won" })}>Segna come acquisita</ActionButton>}
          {lead.status !== "lost" && <ActionButton action={updateLeadAction.bind(null, lead.id, { status: "lost" })}>Segna come persa</ActionButton>}
          {lead.status === "won" && <ButtonLink size="sm" href={`/admin/activities/new?lead=${lead.id}`}>Crea attività</ButtonLink>}
        </div>
      </Panel>)}
    </div>
    {(filters.page > 1 || rows.length > 50) && <nav aria-label="Pagine richieste" className="mt-4 flex gap-4 text-sm">
      {filters.page > 1 && <Link className="underline" href={pageLink(filters.page - 1)}>← Precedente</Link>}
      {rows.length > 50 && <Link className="underline" href={pageLink(filters.page + 1)}>Successiva →</Link>}
    </nav>}
  </>;
}

function businessLabel(kind: string) {
  const labels = new Map([
    ["restaurant", "Ristorante"], ["bar", "Bar"], ["hotel", "Hotel"], ["tour", "Tour"],
    ["shop", "Negozio"], ["wellness", "Benessere"], ["culture", "Cultura"], ["other", "Altro"],
  ]);
  return labels.get(kind) ?? "Altro";
}
