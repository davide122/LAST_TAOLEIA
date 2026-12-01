import { PageHeader } from "@/features/admin/ui";
import { BookingList } from "@/features/partner/BookingList";
import { requireAdminPage } from "@/server/auth/guard";
import { BookingFilters } from "@/server/bookings/input";
import { listAdminBookings } from "@/server/bookings/repository";

export default async function AdminBookingsPage({ searchParams }: PageProps<"/admin/bookings">) {
  await requireAdminPage("admin");
  const filters = BookingFilters.parse(await searchParams);
  const rows = await listAdminBookings(filters);
  return <>
    <PageHeader title="Prenotazioni" subtitle="Richieste dei visitatori per tutte le attività" />
    <BookingList filters={filters} rows={rows} admin />
  </>;
}
