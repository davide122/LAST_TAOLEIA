import { cloudinaryConfigured } from "@/server/activities/cloudinary";
import { requireAdminPage } from "@/server/auth/guard";
import Link from "next/link";
import { listCategories } from "@/server/admin/activities";
import { PageHeader } from "@/features/admin/ui";
import { annualCoverageEnd, dateInRome } from "@/server/sponsorship/dates";
import { ActivityForm } from "../ActivityForm";
import { saveActivityAction } from "../actions";

export default async function NewActivityPage() {
  const { role } = await requireAdminPage();
  const today = dateInRome();
  const categories = await listCategories();
  return (
    <>
      <Link href="/admin/activities" className="text-sm text-lagoon-700 hover:underline">← Attività</Link>
      <PageHeader title="Nuova attività" subtitle="Scrivi in italiano: le altre lingue si generano dopo il salvataggio." />
      <ActivityForm uploadsEnabled={cloudinaryConfigured()} categories={categories} creation={{ today, defaultEnd: annualCoverageEnd(today), staff: role === "editor" }} action={saveActivityAction.bind(null, null)} />
    </>
  );
}
