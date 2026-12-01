import Link from "next/link";
import { notFound } from "next/navigation";
import { getItinerary } from "@/server/admin/itineraries";
import { ActionButton } from "@/features/admin/forms";
import { PageHeader } from "@/features/admin/ui";
import { ItineraryForm } from "../ItineraryForm";
import { deleteItineraryAction, saveItineraryAction } from "../actions";

export default async function EditItineraryPage({ params }: PageProps<"/admin/itineraries/[id]">) {
  const id = Number((await params).id);
  if (!Number.isInteger(id) || id <= 0) notFound();
  const itinerary = await getItinerary(id);
  if (!itinerary) notFound();

  return (
    <>
      <Link href="/admin/itineraries" className="text-sm text-lagoon-700 hover:underline">← Itinerari</Link>
      <PageHeader
        title={itinerary.title}
        actions={
          <ActionButton action={deleteItineraryAction.bind(null, id)} confirm={`Eliminare "${itinerary.title}"?`} variant="danger" size="md">
            Elimina
          </ActionButton>
        }
      />
      <ItineraryForm key={JSON.stringify(itinerary)} initial={itinerary} action={saveItineraryAction.bind(null, id)} />
    </>
  );
}
