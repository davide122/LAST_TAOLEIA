import type { Metadata } from "next";
import { BOOKING } from "@/lib/i18n";
import { bookingStatusLabels } from "@/features/booking/status";
import { getBookingForLink } from "@/server/bookings/repository";
import { verifyBookingLink } from "@/server/bookings/token";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Rispondi a una prenotazione · Taoleia",
  robots: { index: false, follow: false },
};

export default async function BookingLinkPage({ params, searchParams }: PageProps<"/prenotazioni/[token]">) {
  const { token } = await params;
  const link = verifyBookingLink(token);
  const booking = link ? await getBookingForLink(link.id) : null;
  const { esito } = await searchParams;
  const decline = link?.decision === "declined";

  return <main className="grid min-h-dvh place-items-center bg-sand-100 p-4 text-lagoon-900">
    <article className="w-full max-w-lg overflow-hidden rounded-3xl bg-sand-50 shadow-lg ring-1 ring-lagoon-900/10">
      <div className="bg-lagoon-900 px-6 py-4 font-display text-2xl text-sand-50">Taoleia</div>
      <div className="space-y-5 p-6 sm:p-8">
        <h1 className="font-display text-3xl leading-tight">
          {booking ? booking.activity_name : "Link scaduto o non valido"}
        </h1>
        {booking ? <>
          <dl className="grid grid-cols-2 gap-3 rounded-xl bg-sand-100 p-4 text-sm">
            <div><dt className="text-lagoon-700">Richiesta</dt><dd className="font-semibold">#{booking.id}</dd></div>
            <div><dt className="text-lagoon-700">{BOOKING.it.date}</dt>
              <dd className="font-semibold">{new Intl.DateTimeFormat("it-IT", { dateStyle: "long", timeZone: "UTC" })
                .format(new Date(booking.booking_date + "T00:00:00Z"))}</dd></div>
            <div><dt className="text-lagoon-700">{BOOKING.it.time}</dt><dd className="font-semibold">{booking.booking_time}</dd></div>
            <div><dt className="text-lagoon-700">{BOOKING.it.party}</dt><dd className="font-semibold">{booking.party_size}</dd></div>
          </dl>
          {booking.status === "pending" ? (
            <form method="post" action={`/prenotazioni/${token}/rispondi`} className="space-y-4">
              <p>{decline ? "Segnala che la struttura non è disponibile per questa richiesta." : "Conferma la disponibilità e invia la risposta al visitatore."}</p>
              {esito === "dati" && <p role="alert" className="text-sm text-red-800">Controlla il messaggio e l’orario inseriti.</p>}
              {decline && <>
                <label className="grid gap-1 text-sm font-medium">Messaggio al visitatore (facoltativo)
                  <textarea name="message" rows={3} maxLength={300} className="w-full rounded-xl border border-lagoon-900/20 bg-white px-3 py-2" />
                </label>
                <label className="grid gap-1 text-sm font-medium">Orario alternativo nella stessa data (facoltativo)
                  <input type="time" name="alternativeTime" className="w-fit rounded-xl border border-lagoon-900/20 bg-white px-3 py-2" />
                </label>
              </>}
              <button type="submit" className={`w-full rounded-xl px-5 py-3 font-semibold text-white ${decline ? "bg-terracotta-700 hover:brightness-90" : "bg-lagoon-900 hover:bg-lagoon-800"}`}>
                {decline ? "Non disponibile" : "Conferma"}
              </button>
            </form>
          ) : <div role="status" className="rounded-xl bg-sand-100 p-4">
            <p className="font-semibold">{bookingStatusLabels[booking.status]}</p>
            {esito === "invio" && <p className="mt-1 text-sm">La risposta è stata salvata. Contatta il visitatore usando i recapiti nell’email originale.</p>}
          </div>}
        </> : <p>Per consultare la richiesta puoi accedere all’area partner, se hai un account.</p>}
        <a href="/partner#prenotazioni" className="inline-block text-sm font-medium text-lagoon-700 underline">Area partner</a>
      </div>
    </article>
  </main>;
}
