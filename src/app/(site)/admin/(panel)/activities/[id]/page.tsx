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
import { deleteActivityAction, duplicateActivityAction, saveActivityAction, setActivityPublishedAction } from "../actions";
import { hasStoredPosition } from "@/server/admin/publishing";

const TABS = [["scheda", "Scheda"], ["gestione", "Disponibilità e offerte"], ["amministrazione", "Amministrazione"]] as const;
type Tab = (typeof TABS)[number][0];

export default async function EditActivityPage({ params, searchParams }: PageProps<"/admin/activities/[id]">) {
  const { role } = await requireAdminPage();
  const id = EntityId.safeParse(Number((await params).id)).data;
  if (!id) notFound();
  const today = dateInRome();
  const sp = await searchParams;
  const before = AuditId.safeParse(sp.cronologiaPrima).data;
  const tab: Tab = TABS.some(([key]) => key === sp.tab) ? sp.tab as Tab : before ? "amministrazione" : "scheda";
  const [activity, translations, categories, stats, sponsorship, accounts, authorship, history, offers, closures, availability] = await Promise.all([
    getActivity(id), getTranslations(id), listCategories(), getActivityStats(id, today),
    role === "admin" ? getActivitySponsorship(id, today) : null,
    role === "admin" ? listPartnerAccounts(id) : null, activityAuthorship(id),
    role === "admin" ? activityHistory(id, before) : null, listActivityOffers(id), listClosures(id, today), availabilityOn([id], today),
  ]);
  const positioned = await hasStoredPosition(id);
  if (!activity) notFound();

  const commercial = isCommercialPlace(activity.kind, activity.attributes);
  const hasActivePayment = !commercial && await hasVerifiedPayment(id, today);
  const defaultEnd = annualCoverageEnd(today);
  const { created, updated } = authorship;
  const latest = updated ?? created;
  return (
    <>
      <Link href="/admin/activities" className="text-sm text-lagoon-700 hover:underline">← Attività</Link>
      <PageHeader title={activity.name} subtitle={<span className="inline-flex flex-wrap items-center gap-2">
        <Badge tone={activity.published ? "good" : "warn"}>{activity.published ? "Pubblicata" : "Bozza"}</Badge>{activity.category ?? "Senza categoria"}
      </span>} actions={
        <div className="flex flex-wrap gap-2">
          {commercial ? <ButtonLink href={`/admin/activities/${id}?tab=amministrazione#duplica`} variant="ghost">Duplica</ButtonLink> : activity.kind && <ActionButton action={duplicateActivityAction.bind(null, id)} size="md" pendingLabel="Duplicazione…"
            leavesPage confirm={`Creare una copia di “${activity.name}” con immagini e traduzioni? La copia nasce come bozza.`}>Duplica</ActionButton>}
          {role === "admin" && <ActionButton action={deleteActivityAction.bind(null, id)} leavesPage
            confirm={`Eliminare definitivamente “${activity.name}” con immagini, traduzioni, pagamenti, account partner e prenotazioni?`}
            variant="danger" size="md" pendingLabel="Eliminazione…">Elimina</ActionButton>}
        </div>
      } />
      <div className="mb-4">
        <p className="text-sm text-lagoon-700">
          {created ? `Creata da ${created.name} il ${formatDate(created.date)}` : "Autore della creazione non registrato"}
          {latest && ` · Ultima modifica di ${latest.name} il ${formatDate(latest.date)}`}
        </p>
        {created?.archived && !activity.published && role === "admin" &&
          <p className="mt-1 text-sm">Bozza archiviata in revisione. <Link href="/admin/review#bozze-archiviate" className="underline">Apri revisione</Link></p>}
      </div>
      {sp.created && <div className="mb-4"><Notice tone="success">Bozza creata. Completa le informazioni che mancano: le trovi elencate qui sotto.</Notice></div>}
      {sp.duplicated && <div className="mb-4"><Notice tone="success">Copia creata come bozza. Cambia il nome e controlla i dati prima di pubblicarla.</Notice></div>}
      <nav aria-label="Sezioni della scheda" className="mb-5 flex flex-wrap gap-1 border-b border-lagoon-900/10">
        {TABS.map(([key, label]) => (
          <Link key={key} href={key === "scheda" ? `/admin/activities/${id}` : `/admin/activities/${id}?tab=${key}`} scroll={false}
            aria-current={tab === key ? "page" : undefined}
            className={`-mb-px rounded-t-xl px-4 py-2 text-sm ${tab === key ? "border border-b-white border-lagoon-900/10 bg-white font-semibold" : "text-lagoon-700 hover:bg-sand-50"}`}>
            {label}
          </Link>
        ))}
      </nav>
      {tab === "scheda" && <div className="space-y-6">
        <ActivityForm uploadsEnabled={cloudinaryConfigured()} key={id} initial={activity} categories={categories}
          paymentDefaults={{ today, defaultEnd, hasActivePayment, staff: role === "editor" }} action={saveActivityAction.bind(null, id)}
          publish={{ published: activity.published, canPublish: role === "admin", hasStoredPosition: positioned,
            translations: Object.keys(translations), setPublished: setActivityPublishedAction.bind(null, id) }} />
        <div id="traduzioni" className="scroll-mt-4"><TranslationsPanel activityId={id} kind={activity.kind} translations={translations} /></div>
      </div>}
      {tab === "gestione" && <div className="space-y-6">
        <p className="text-sm text-lagoon-700">Chiusure, giorni di apertura e offerte riservate ai visitatori di Taoleia.</p>
        <AvailabilityPanel closures={closures} today={today} availability={availability.get(id) ?? { status: "open" }}
          save={saveActivityAvailabilityAction.bind(null, id)} remove={removeActivityAvailabilityAction.bind(null, id)} />
        <OffersPanel activityId={id} offers={offers} canDelete={role === "admin"} />
      </div>}
      {tab === "amministrazione" && <div className="space-y-6">
        {commercial && <div id="duplica" className="scroll-mt-4">
          <Panel title="Duplica attività commerciale">
            <p className="mb-3 text-sm">Registra l’incasso per la nuova scheda. La copia include immagini e traduzioni e nasce come bozza.</p>
            <DuplicatePaymentForm id={id} today={today} defaultEnd={defaultEnd} />
          </Panel>
        </div>}
        {sponsorship && <SponsorshipPanel activityId={id} today={today} data={sponsorship} />}
        {accounts && <PartnerAccounts activityId={id} accounts={accounts} />}
        <div id="statistiche" className="scroll-mt-4">
          <ActivityStatistics stats={stats} report={role === "admin" && <ButtonLink href={`/admin/activities/${id}/report`} prefetch={false}>Report per il partner</ButtonLink>} />
        </div>
        {history && <ActivityHistory activityId={id} history={history} older={Boolean(before)} />}
      </div>}
    </>
  );
}
