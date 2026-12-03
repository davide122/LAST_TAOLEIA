import Link from "next/link";
import { requireAdminPage } from "@/server/auth/guard";
import { listAgenda } from "@/server/admin/events";
import { Badge, ButtonLink, EmptyState, formatDate, PageHeader, Panel } from "@/features/admin/ui";

const sections = [
  ["today", "Oggi"], ["week", "Questa settimana"], ["later", "Più avanti"], ["past", "Eventi passati"],
] as const;

export default async function EventsPage() {
  await requireAdminPage();
  const events = await listAgenda();
  return <>
    <PageHeader title="Agenda eventi" actions={<ButtonLink href="/admin/events/new" variant="accent">Nuovo evento</ButtonLink>} />
    {!events.length && <EmptyState title="Nessun evento in agenda" />}
    <div className="space-y-4">
      {sections.map(([key, title]) => {
        const rows = events.filter((event) => event.section === key);
        if (!rows.length) return null;
        return <Panel key={key} title={title}>
          <ul className="divide-y divide-lagoon-900/10">
            {rows.map((event) => <li key={event.id} className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
              <div>
                <Link href={`/admin/events/${event.id}`} className="font-semibold hover:underline">{event.title}</Link>
                <p className="text-sm text-lagoon-700">{[
                  formatDate(event.starts_at), event.category, event.venue_name || event.activity_name,
                ].filter(Boolean).join(" · ")}</p>
              </div>
              <div className="flex gap-2">
                {event.sponsored && <Badge>Sponsorizzato</Badge>}
                {event.source_name && <Badge>Da {event.source_name}</Badge>}
                <Badge tone={event.published ? "good" : "warn"}>{event.published ? "Pubblicato" : "Bozza"}</Badge>
              </div>
            </li>)}
          </ul>
        </Panel>;
      })}
    </div>
  </>;
}
