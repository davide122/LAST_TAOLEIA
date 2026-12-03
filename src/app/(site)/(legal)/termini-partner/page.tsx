import type { Metadata } from "next";
import Link from "next/link";
import { LEGAL } from "@/lib/legal";

export const metadata: Metadata = { title: "Condizioni per i partner · Taoleia" };

export default function PartnerTerms() {
  return (
    <>
      <h1>Condizioni per le attività partner</h1>
      <p>Ultimo aggiornamento: {LEGAL.updated}. Fornitore del servizio: {LEGAL.controller}, P.IVA {LEGAL.vat}.</p>

      <h2>1. Il servizio</h2>
      <p>
        L&apos;attività partner è presente in Taoleia con una scheda (testi, foto, dettagli pratici, posizione sulla mappa) e, secondo il piano scelto,
        audioguida, prenotazioni dirette e report. I contenuti sono curati dalla nostra redazione sulla base delle informazioni fornite dal partner.
      </p>

      <h2>2. Come vengono proposti i partner</h2>
      <p>
        Taoleia propone sempre luoghi pertinenti alla richiesta del visitatore. Tra luoghi ugualmente pertinenti, i partner con un piano attivo hanno la precedenza,
        con un vantaggio crescente ma limitato in base al piano. Nessun pagamento cambia fatti, contenuti o pertinenza. Quando previsto, la natura di partner è indicata
        al visitatore. Dettagli in <Link href="/come-funziona">Come sceglie Taoleia</Link>.
      </p>

      <h2>3. Pagamento e durata</h2>
      <p>
        Il piano copre il periodo indicato nell&apos;accordo. La presenza in guida di un&apos;attività commerciale richiede un pagamento registrato e verificato.
        Alla scadenza, senza rinnovo, la precedenza tra i suggerimenti cessa.
      </p>

      <h2>4. Obblighi del partner</h2>
      <ul>
        <li>Fornire informazioni vere e aggiornate (orari, prezzi, servizi) e comunicare le variazioni.</li>
        <li>Disporre dei diritti sulle immagini fornite.</li>
        <li>Gestire con diligenza le richieste di prenotazione ricevute e i dati personali dei visitatori, solo per quello scopo.</li>
        <li>Custodire le proprie credenziali di accesso all&apos;area riservata.</li>
      </ul>

      <h2>5. Dati e statistiche</h2>
      <p>
        L&apos;area riservata mostra statistiche aggregate e anonime: aperture della scheda, posizione nella categoria, domande che hanno portato alla scheda. Non vengono
        comunicati dati che identifichino i visitatori, salvo quelli inseriti volontariamente in una richiesta di prenotazione.
      </p>

      <h2>6. Contatti</h2>
      <p>Per qualsiasi richiesta: {LEGAL.email}.</p>
    </>
  );
}
