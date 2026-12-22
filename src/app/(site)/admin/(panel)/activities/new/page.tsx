import { cloudinaryConfigured } from "@/server/activities/cloudinary";
import { requireAdminPage } from "@/server/auth/guard";
import Link from "next/link";
import { wonLeadPrefill } from "@/server/admin/leads";
import { EntityId } from "@/server/admin/validation";
import { listCategories } from "@/server/admin/activities";
import { Notice, PageHeader } from "@/features/admin/ui";
import { annualCoverageEnd, dateInRome } from "@/server/sponsorship/dates";
import { ActivityForm } from "../ActivityForm";
import { createActivityFromLeadAction, saveActivityAction } from "../actions";

export default async function NewActivityPage({ searchParams }: PageProps<"/admin/activities/new">) {
  const { role } = await requireAdminPage();
  const today = dateInRome();
  const rawLead = (await searchParams).lead;
  const lead = typeof rawLead === "string" ? EntityId.safeParse(Number(rawLead)).data : undefined;
  const [categories, prefill] = await Promise.all([listCategories(), role === "admin" && lead ? wonLeadPrefill(lead) : undefined]);
  return (
    <>
      <Link href="/admin/activities" className="text-sm text-lagoon-700 hover:underline">← Attività</Link>
      <PageHeader title="Nuova attività" subtitle="Scrivi in italiano: le altre lingue si generano dopo il salvataggio." />
      <Notice>La scheda nasce come bozza: nessun visitatore la vedrà e Taoleia non la userà finché un amministratore non la pubblica. Dopo il primo salvataggio vedrai cosa manca.</Notice>
      <ActivityForm uploadsEnabled={cloudinaryConfigured()} categories={categories} prefill={prefill} paymentDefaults={{ today, defaultEnd: annualCoverageEnd(today), staff: role === "editor" }} action={prefill ? createActivityFromLeadAction : saveActivityAction.bind(null, null)} />
    </>
  );
}
