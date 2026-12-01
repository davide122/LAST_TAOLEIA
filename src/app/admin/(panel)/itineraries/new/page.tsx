import { requireAdminPage } from "@/server/auth/guard";
import Link from "next/link";
import { PageHeader } from "@/features/admin/ui";
import { ItineraryForm } from "../ItineraryForm";
import { saveItineraryAction } from "../actions";

export default async function NewItineraryPage() {
  await requireAdminPage();
  return (
    <>
      <Link href="/admin/itineraries" className="text-sm text-lagoon-700 hover:underline">← Itinerari</Link>
      <PageHeader title="Nuovo itinerario" />
      <ItineraryForm action={saveItineraryAction.bind(null, null)} />
    </>
  );
}
