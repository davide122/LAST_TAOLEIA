import { requireAdminPage } from "@/server/auth/guard";
import { itineraryPlaces } from "@/server/admin/itineraries";
import Link from "next/link";
import { PageHeader } from "@/features/admin/ui";
import { ItineraryForm } from "../ItineraryForm";
import { saveItineraryAction } from "../actions";

export default async function NewItineraryPage() {
  await requireAdminPage();
  const places = await itineraryPlaces();
  return (
    <>
      <Link href="/admin/itineraries" className="text-sm text-lagoon-700 hover:underline">← Itinerari</Link>
      <PageHeader title="Nuovo itinerario" />
      <ItineraryForm places={places} action={saveItineraryAction.bind(null, null)} />
    </>
  );
}
