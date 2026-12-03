import Link from "next/link";
import { dateInRome } from "@/server/sponsorship/dates";
import { Badge, Button, ButtonLink, EmptyState, Field, formatCalendarDate, inputClass, Panel } from "@/features/admin/ui";
import { ActionButton } from "@/features/admin/forms";
import { bookingDecisionChannels, bookingStatusLabels } from "@/features/booking/status";
import { decideAdminBookingAction } from "@/app/(site)/admin/(panel)/bookings/actions";
import type { BookingFilters } from "@/server/bookings/input";
import { BOOKING_PAGE_SIZE, type ListedBooking } from "@/server/bookings/repository";
import type { z } from "zod";
import { DecideBooking } from "./DecideBooking";

export function BookingList({ filters, rows, admin = false, period }: {
  filters: z.infer<typeof BookingFilters>;
  rows: ListedBooking[];
  admin?: boolean;
  period?: number;
}) {
  const today = dateInRome();
  const base = admin ? "/admin/bookings" : "/partner";
  const params = new URLSearchParams();
  if (filters.status) params.set("status", filters.status);
  if (filters.from) params.set("from", filters.from);
  if (filters.to) params.set("to", filters.to);
  const csv = `/api/partner/bookings/export?${params}`;
  if (period) params.set("period", String(period));
  const pageLink = (page: number) => {
    const next = new URLSearchParams(params);
    next.set("page", String(page));
    return `${base}?${next}#prenotazioni`;
  };

  return <div id="prenotazioni" className="scroll-mt-6">
    <Panel title="Prenotazioni" actions={!admin && <a className="text-sm font-medium text-terracotta-700 underline" href={csv}>Esporta CSV</a>}>
      <form action={`${base}#prenotazioni`} className="mb-5 flex flex-wrap items-end gap-3 rounded-xl bg-sand-50 p-4">
        {period && <input type="hidden" name="period" value={period} />}
        <Field label="Stato">
          <select name="status" defaultValue={filters.status ?? ""} className={inputClass}>
            <option value="">Tutti</option>
            {Object.entries(bookingStatusLabels).map(([key, title]) => <option key={key} value={key}>{title}</option>)}
          </select>
        </Field>
        <Field label="Dal"><input type="date" name="from" defaultValue={filters.from ?? ""} className={inputClass} /></Field>
        <Field label="Al"><input type="date" name="to" defaultValue={filters.to ?? ""} className={inputClass} /></Field>
        <Button type="submit">Filtra</Button>
        <Link className="self-center text-sm underline" href={period ? `${base}?period=${period}#prenotazioni` : base}>Azzera</Link>
      </form>
      {rows.length ? <ul className="divide-y divide-lagoon-900/10">
        {rows.slice(0, BOOKING_PAGE_SIZE).map((booking) => (
          <li key={booking.id} className={`grid gap-3 py-4 sm:grid-cols-[minmax(0,1fr)_auto] ${admin && booking.overdue ? "rounded-lg bg-amber-50 px-3" : ""}`}>
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <p className="break-all font-semibold">{booking.visitor_name}</p>
                <Badge tone={booking.status === "confirmed" ? "good" : booking.status === "pending" ? "warn" : "neutral"}>
                  {bookingStatusLabels[booking.status]}
                </Badge>
                {!admin && booking.booking_date === today && <Badge>Oggi</Badge>}
                {admin && <span className="text-sm text-lagoon-700">{booking.activity_name}</span>}
                {admin && booking.overdue && <Badge tone="warn">In attesa da oltre 2 ore</Badge>}
              </div>
              <p className="text-sm">{formatCalendarDate(booking.booking_date)} · {booking.booking_time} · {booking.party_size} {booking.party_size === 1 ? "persona" : "persone"}</p>
              <p className="break-all text-sm text-lagoon-700">
                <a className="underline" href={`mailto:${encodeURIComponent(booking.visitor_email)}`}>{booking.visitor_email}</a>
                {booking.visitor_phone && <> · {booking.visitor_phone}</>}
              </p>
              {booking.notes && <p className="whitespace-pre-wrap break-words text-sm text-lagoon-800">{booking.notes}</p>}
              {admin && booking.decided_via && <p className="text-sm text-lagoon-700">
                {[bookingDecisionChannels[booking.decided_via], booking.decided_by].filter(Boolean).join(" · ")}
              </p>}
              {admin && booking.decline_message && <p className="whitespace-pre-wrap break-words text-sm">Messaggio inviato · {booking.decline_message}</p>}
              {admin && booking.alternative_time && <p className="text-sm">Orario alternativo · {booking.alternative_time}</p>}
            </div>
            {!admin && <DecideBooking id={booking.id} canDecide={booking.status === "pending"} />}
            {admin && booking.status === "pending" && <div className="flex flex-wrap gap-2">
              <ActionButton action={decideAdminBookingAction.bind(null, booking.id, "confirmed")}
                variant="primary" confirm="Confermare la prenotazione e avvisare il visitatore?">Conferma</ActionButton>
              <ActionButton action={decideAdminBookingAction.bind(null, booking.id, "declined")}
                variant="danger" confirm="Rifiutare la richiesta e avvisare il visitatore?">Non disponibile</ActionButton>
            </div>}
          </li>
        ))}
      </ul> : <EmptyState title="Nessuna richiesta per questi filtri" />}
      {(filters.page > 1 || rows.length > BOOKING_PAGE_SIZE) && <nav aria-label="Pagine delle prenotazioni" className="mt-4 flex gap-2">
        {filters.page > 1 && <ButtonLink variant="ghost" href={pageLink(filters.page - 1)} prefetch={false}>Precedente</ButtonLink>}
        {rows.length > BOOKING_PAGE_SIZE && <ButtonLink variant="ghost" href={pageLink(filters.page + 1)} prefetch={false}>Successiva</ButtonLink>}
      </nav>}
    </Panel>
  </div>;
}
