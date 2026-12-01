import { listPartnerAccounts } from "@/server/partner/accounts";
import { PartnerAccounts } from "../PartnerAccounts";
import { cloudinaryConfigured } from "@/server/activities/cloudinary";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getActivity, getTranslations, listCategories } from "@/server/admin/activities";
import { EntityId } from "@/server/admin/validation";
import { getActivityStats } from "@/server/admin/reports";
import { getActivitySponsorship } from "@/server/admin/sponsorship";
import { dateInRome } from "@/server/sponsorship/dates";
import { requireAdminPage } from "@/server/auth/guard";
import { ActionButton } from "@/features/admin/forms";
import { ActivityStatistics } from "@/features/admin/ActivityStatistics";
import { ButtonLink, Notice, PageHeader } from "@/features/admin/ui";
import { ActivityForm } from "../ActivityForm";
import { SponsorshipPanel } from "../SponsorshipPanel";
import { TranslationsPanel } from "../TranslationsPanel";
import { deleteActivityAction, duplicateActivityAction, saveActivityAction } from "../actions";

const sections = [
  ["info", "Info"], ["contenuti", "Contenuti"], ["dettagli", "Dettagli pratici"], ["immagini", "Immagini"],
  ["traduzioni", "Traduzioni"], ["sponsorizzazione", "Sponsorizzazione"], ["statistiche", "Statistiche"], ["account-partner", "Account partner"],
];

export default async function EditActivityPage({ params, searchParams }: PageProps<"/admin/activities/[id]">) {
  const { role } = await requireAdminPage();
  const id = EntityId.safeParse(Number((await params).id)).data;
  if (!id) notFound();
  const today = dateInRome();
  const [activity, translations, categories, stats, sponsorship, accounts, sp] = await Promise.all([
    getActivity(id), getTranslations(id), listCategories(), getActivityStats(id, today),
    role === "admin" ? getActivitySponsorship(id, today) : null,
    role === "admin" ? listPartnerAccounts(id) : null, searchParams,
  ]);
  if (!activity) notFound();

  return (
    <>
      <Link href="/admin/activities" className="text-sm text-lagoon-700 hover:underline">← Attività</Link>
      <PageHeader title={activity.name} subtitle={activity.category ?? "Senza categoria"} actions={
        <div className="flex flex-wrap gap-2">
          <ActionButton action={duplicateActivityAction.bind(null, id)} size="md" pendingLabel="Duplicazione…"
            leavesPage confirm={`Creare una copia di “${activity.name}” con immagini e traduzioni?`}>Duplica</ActionButton>
          {role === "admin" && <ActionButton action={deleteActivityAction.bind(null, id)} leavesPage
            confirm={`Eliminare definitivamente “${activity.name}” con immagini, traduzioni, pagamenti, account partner e prenotazioni?`}
            variant="danger" size="md" pendingLabel="Eliminazione…">Elimina</ActionButton>}
        </div>
      } />
      {sp.created && <div className="mb-4"><Notice tone="success">Attività creata.</Notice></div>}
      {sp.duplicated && <div className="mb-4"><Notice tone="success">Copia creata. Rivedi il nome prima di salvare.</Notice></div>}
      <nav aria-label="Sezioni della scheda" className="mb-5 flex flex-wrap gap-2">
        {sections.filter(([key]) => (key !== "sponsorizzazione" || sponsorship) && (key !== "account-partner" || accounts)).map(([key, label]) => (
          <a key={key} href={`#${key}`} className="rounded-full bg-white px-3 py-1.5 text-sm ring-1 ring-lagoon-900/10 hover:bg-sand-50">{label}</a>
        ))}
      </nav>
      <div className="space-y-6">
        <ActivityForm uploadsEnabled={cloudinaryConfigured()} key={id} initial={activity} categories={categories} action={saveActivityAction.bind(null, id)} />
        <div id="traduzioni" className="scroll-mt-4"><TranslationsPanel activityId={id} kind={activity.kind} translations={translations} /></div>
        {sponsorship && <SponsorshipPanel activityId={id} today={today} data={sponsorship} />}
        {accounts && <PartnerAccounts activityId={id} accounts={accounts} />}
        <div id="statistiche" className="scroll-mt-4">
          <ActivityStatistics stats={stats} report={role === "admin" && <ButtonLink href={`/admin/activities/${id}/report`} prefetch={false}>Report per il partner</ButtonLink>} />
        </div>
      </div>
    </>
  );
}
