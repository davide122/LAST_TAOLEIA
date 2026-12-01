import { csvDownload } from "@/server/admin/csv";
import { BookingFilters } from "@/server/bookings/input";
import { listPartnerBookings } from "@/server/bookings/repository";
import { requirePartnerApi } from "@/server/partner/guard";

export async function GET(req: Request) {
  const session = await requirePartnerApi();
  if (session instanceof Response) return session;
  const filters = BookingFilters.parse(Object.fromEntries(new URL(req.url).searchParams));
  const rows = await listPartnerBookings(session, filters, true);
  return csvDownload("prenotazioni-taoleia.csv", [
    ["ID", "Stato", "Nome", "Email", "Telefono", "Data", "Ora", "Persone", "Note", "Lingua", "Ricevuta", "Risposta", "Consenso"],
    ...rows.map((b) => [b.id, b.status, b.visitor_name, b.visitor_email, b.visitor_phone, b.booking_date, b.booking_time,
      b.party_size, b.notes, b.language, b.created_at, b.decided_at, b.consent_at]),
  ]);
}
