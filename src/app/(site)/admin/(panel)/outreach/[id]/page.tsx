import { notFound } from "next/navigation";
import { ActionButton } from "@/features/admin/forms";
import { Badge, ButtonLink, formatDate, Notice, PageHeader, Panel } from "@/features/admin/ui";
import { siteUrl } from "@/lib/site";
import { EntityId } from "@/server/admin/validation";
import { requireAdminPage } from "@/server/auth/guard";
import { getContact } from "@/server/outreach/contacts";
import { generateOutreachAction, suppressOutreachAction } from "../actions";
import { statusLabel } from "../status";
import { ContactDetailsForm, OutreachDraftForm, OutreachStatusForm } from "./ContactForms";

export const maxDuration = 30;

export default async function OutreachContactPage({ params }: PageProps<"/admin/outreach/[id]">) {
  await requireAdminPage("admin");
  const rawId = (await params).id;
  const id = EntityId.safeParse(/^\d+$/.test(rawId) ? Number(rawId) : NaN);
  if (!id.success) notFound();
  const contact = await getContact(id.data);
  if (!contact) notFound();

  const stopped = contact.status === "unsubscribed" || contact.status === "bounced";
  const editable = ["new", "ready"].includes(contact.status) && !contact.sent_at && !contact.send_claimed_at;
  return <>
    <PageHeader title={contact.business_name} subtitle={[contact.category, contact.zone].filter(Boolean).join(" · ")}
      actions={<ButtonLink href="/admin/outreach" variant="ghost">Tutti i contatti</ButtonLink>} />
    <div className="space-y-5">
      {contact.last_error ? <Notice tone="error">{contact.last_error}</Notice> :
        contact.send_claimed_at && <Notice>Invio in corso o esito da verificare.</Notice>}
      <Panel title="Stato del contatto" actions={<Badge tone={stopped ? "warn" : "neutral"}>{statusLabel[contact.status]}</Badge>}>
        {contact.sent_at && <p className="mb-3 text-sm">Inviata il {formatDate(contact.sent_at)}</p>}
        <div className="flex flex-wrap items-end gap-3">
          {!stopped && !contact.send_claimed_at && <OutreachStatusForm id={contact.id} canReset={editable && contact.status === "ready"} />}
          {!stopped && <ActionButton action={suppressOutreachAction.bind(null, contact.id)} variant="danger" size="md"
            confirm="Escludere questo contatto dagli invii futuri?">
            Non contattare
          </ActionButton>}
        </div>
      </Panel>
      <Panel title="Email di presentazione" actions={editable && <ActionButton
        action={generateOutreachAction.bind(null, contact.id)} variant="accent" size="md"
        confirm={contact.body ? "Sostituire la bozza salvata con una nuova?" : undefined}
        pendingLabel="Scrittura in corso…">Scrivi con Taoleia</ActionButton>}>
        <OutreachDraftForm key={contact.generated_at ?? contact.id} contact={contact} baseUrl={siteUrl()} editable={editable}
          canQueue={!!(contact.generated_at && contact.email && contact.consent_evidence)} />
      </Panel>
      <Panel title="Scheda attività">
        <ContactDetailsForm contact={contact} identityLocked={!editable} />
      </Panel>
    </div>
  </>;
}
