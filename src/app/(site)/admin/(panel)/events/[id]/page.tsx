import { LANGUAGE_NAMES, type Lang } from "@/lib/i18n";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionButton } from "@/features/admin/forms";
import { Badge, PageHeader, Panel } from "@/features/admin/ui";
import { listActivityChoices } from "@/server/admin/activities";
import { getEvent } from "@/server/admin/events";
import { EntityId } from "@/server/admin/validation";
import { requireAdminPage } from "@/server/auth/guard";
import { EventForm } from "../EventForm";
import { deleteEventAction, duplicateEventAction, publishEventAction, translateEventAction } from "../actions";

export default async function EditEventPage({ params }: PageProps<"/admin/events/[id]">) {
  const actor = await requireAdminPage();
  const id = EntityId.safeParse(Number((await params).id)).data;
  if (!id) notFound();
  const [event, activities] = await Promise.all([getEvent(id), listActivityChoices()]);
  if (!event) notFound();
  return <>
    <Link href="/admin/events" className="text-sm underline">← Agenda eventi</Link>
    <PageHeader title={event.title} subtitle={event.category} actions={<div className="flex flex-wrap gap-2">
      <ActionButton action={publishEventAction.bind(null, id, !event.published)} variant="primary">
        {event.published ? "Riporta in bozza" : "Pubblica"}
      </ActionButton>
      <ActionButton action={translateEventAction.bind(null, id)} pendingLabel="Traduzione…">Traduci con AI</ActionButton>
      <ActionButton action={duplicateEventAction.bind(null, id)} pendingLabel="Duplicazione…">Duplica</ActionButton>
      {actor.role === "admin" && <ActionButton action={deleteEventAction.bind(null, id)} variant="danger"
        confirm={`Eliminare “${event.title}”?`}>Elimina</ActionButton>}
    </div>} />
    <div className="mb-4 flex flex-wrap items-center gap-2">
      <Badge tone={event.published ? "good" : "warn"}>{event.published ? "Pubblicato" : "Bozza"}</Badge>
      {event.source_url && <span className="text-sm text-lagoon-700">
        Trovato nella rassegna stampa ({event.source_name}): <a href={event.source_url} target="_blank" rel="noopener noreferrer"
          className="font-medium text-terracotta-600 underline">verifica data e orario sulla fonte ↗</a>
      </span>}
    </div>
    <EventForm event={event} activities={activities} />
    {Object.keys(event.translations ?? {}).length > 0 && <div className="mt-4">
      <Panel title="Traduzioni">
        <div className="grid gap-4 sm:grid-cols-2">
          {Object.entries(event.translations).map(([lang, entry]) => <div key={lang} className="text-sm">
            <p className="text-lagoon-700">{LANGUAGE_NAMES[lang as Lang]}</p>
            <p className="font-semibold">{entry.title}</p>
            {entry.description && <p className="whitespace-pre-wrap">{entry.description}</p>}
          </div>)}
        </div>
      </Panel>
    </div>}
  </>;
}
