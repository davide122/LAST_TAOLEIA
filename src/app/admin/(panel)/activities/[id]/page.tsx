import { AvailabilityPanel } from "@/features/admin/AvailabilityPanel";
import { availabilityOn, listClosures } from "@/server/availability/repository";
import { removeActivityAvailabilityAction, saveActivityAvailabilityAction } from "../availability-actions";
import { listActivityOffers } from "@/server/admin/offers";
import { OffersPanel } from "../OffersPanel";
import { listPartnerAccounts } from "@/server/partner/accounts";
import { PartnerAccounts } from "../PartnerAccounts";
import { cloudinaryConfigured } from "@/server/activities/cloudinary";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getActivity, getTranslations, listCategories } from "@/server/admin/activities";
import { EntityId } from "@/server/admin/validation";
import { getActivityStats } from "@/server/admin/reports";
import { isCommercialPlace } from "@/lib/place-kinds";
import { DuplicatePaymentForm } from "../PaymentForm";
import { getActivitySponsorship, hasVerifiedPayment } from "@/server/admin/sponsorship";
import { annualCoverageEnd, dateInRome } from "@/server/sponsorship/dates";
import { requireAdminPage } from "@/server/auth/guard";
import { ActionButton } from "@/features/admin/forms";
import { ActivityStatistics } from "@/features/admin/ActivityStatistics";
import { Badge, ButtonLink, formatDate, Notice, PageHeader, Panel } from "@/features/admin/ui";
import { activityAuthorship, activityHistory, AuditId } from "@/server/admin/review";
import { ActivityHistory } from "../ActivityHistory";
import { ActivityForm } from "../ActivityForm";
import { SponsorshipPanel } from "../SponsorshipPanel";
import { TranslationsPanel } from "../TranslationsPanel";
import { deleteActivityAction, duplicateActivityAction, saveActivityAction } from "../actions";

const sections = [
  ["info", "Info"], ["contenuti", "Contenuti"], ["dettagli", "Dettagli pratici"], ["immagini", "Immagini"],
  ["traduzioni", "Traduzioni"], ["disponibilita", "Disponibilità"], ["offerte-esclusive", "Offerte esclusive"], ["cronologia", "Cronologia"], ["sponsorizzazione", "Sponsorizzazione"], ["statistiche", "Statistiche"], ["account-partner", "Account partner"],
];

export default async function EditActivityPage({ params, searchParams }: PageProps<"/admin/activities/[id]">) {
  const { role } = await requireAdminPage();
  const id = EntityId.safeParse(Number((await params).id)).data;
  if (!id) notFound();
  const today = dateInRome();
  const sp = await searchParams;
  const before = AuditId.safeParse(sp.cronologiaPrima).data;
  const [activity, translations, categories, stats, sponsorship, accounts, authorship, history, offers, closures, availability] = await Promise.all([
    getActivity(id), getTranslations(id), listCategories(), getActivityStats(id, today),
    role === "admin" ? getActivitySponsorship(id, today) : null,
    role === "admin" ? listPartnerAccounts(id) : null, activityAuthorship(id),
    role === "admin" ? activityHistory(id, before) : null, listActivityOffers(id), listClosures(id, today), availabilityOn([id], today),
  ]);
  if (!activity) notFound();

  const commercial = isCommercialPlace(activity.kind, activity.attributes);
  const hasActivePayment = !commercial && await hasVerifiedPayment(id, today);
  const defaultEnd = annualCoverageEnd(today);
  const { created, updated } = authorship;
  const latest = updated ?? created;
  return (
    <>
      <Link href="/admin/activities" className="text-sm text-lagoon-700 hover:underline">← Attività</Link>
      <PageHeader title={activity.name} subtitle={activity.category ?? "Senza categoria"} actions={
        <div className="flex flex-wrap gap-2">
          {commercial ? <ButtonLink href="#duplica" variant="ghost">Duplica</ButtonLink> : activity.kind && <ActionButton action={duplicateActivityAction.bind(null, id)} size="md" pendingLabel="Duplicazione…"
            leavesPage confirm={`Creare una copia di “${activity.name}” con immagini e traduzioni?`}>Duplica</ActionButton>}
          {role === "admin" && <ActionButton action={deleteActivityAction.bind(null, id)} leavesPage
            confirm={`Eliminare definitivamente “${activity.name}” con immagini, traduzioni, pagamenti, account partner e prenotazioni?`}
            variant="danger" size="md" pendingLabel="Eliminazione…">Elimina</ActionButton>}
        </div>
      } />
      <div className="mb-4 space-y-2">
        {!activity.published && <Badge tone="warn">{created?.archived ? "Bozza archiviata" : "Bozza: in attesa di approvazione"}</Badge>}
        {created?.archived && !activity.published && role === "admin" &&
          <Link href="/admin/review#bozze-archiviate" className="ml-2 text-sm underline">Apri revisione</Link>}
        <p className="text-sm text-lagoon-700">
          {created ? `Creata da ${created.name} il ${formatDate(created.date)}` : "Autore della creazione non registrato"}
          {latest && ` · Ultima modifica di ${latest.name} il ${formatDate(latest.date)}`}
        </p>
      </div>
      {sp.created && <div className="mb-4"><Notice tone="success">Attività creata.</Notice></div>}
      {sp.duplicated && <div className="mb-4"><Notice tone="success">Copia creata. Rivedi il nome prima di salvare.</Notice></div>}
      <nav aria-label="Sezioni della scheda" className="mb-5 flex flex-wrap gap-2">
        {sections.filter(([key]) => (key !== "sponsorizzazione" || sponsorship) && (key !== "account-partner" || accounts) && (key !== "cronologia" || history)).map(([key, label]) => (
          <a key={key} href={`#${key}`} className="rounded-full bg-white px-3 py-1.5 text-sm ring-1 ring-lagoon-900/10 hover:bg-sand-50">{label}</a>
        ))}
      </nav>
      <div className="space-y-6">
        <ActivityForm uploadsEnabled={cloudinaryConfigured()} key={id} initial={activity} categories={categories} paymentDefaults={{ today, defaultEnd, hasActivePayment, staff: role === "editor" }} action={saveActivityAction.bind(null, id)} />
        {commercial && <div id="duplica" className="scroll-mt-4">
          <Panel title="Duplica attività commerciale">
            <p className="mb-3 text-sm">Registra l’incasso per la nuova scheda. La copia include immagini e traduzioni.</p>
            <DuplicatePaymentForm id={id} today={today} defaultEnd={defaultEnd} />
          </Panel>
        </div>}
        <div id="traduzioni" className="scroll-mt-4"><TranslationsPanel activityId={id} kind={activity.kind} translations={translations} /></div>
        <AvailabilityPanel closures={closures} today={today} availability={availability.get(id) ?? { status: "open" }}
          save={saveActivityAvailabilityAction.bind(null, id)} remove={removeActivityAvailabilityAction.bind(null, id)} />
        <OffersPanel activityId={id} offers={offers} canDelete={role === "admin"} />
        {history && <ActivityHistory activityId={id} history={history} older={Boolean(before)} />}
        {sponsorship && <SponsorshipPanel activityId={id} today={today} data={sponsorship} />}
        {accounts && <PartnerAccounts activityId={id} accounts={accounts} />}
        <div id="statistiche" className="scroll-mt-4">
          <ActivityStatistics stats={stats} report={role === "admin" && <ButtonLink href={`/admin/activities/${id}/report`} prefetch={false}>Report per il partner</ButtonLink>} />
        </div>
      </div>
    </>
  );
}
