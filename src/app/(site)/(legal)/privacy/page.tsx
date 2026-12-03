import type { Metadata } from "next";
import Link from "next/link";
import { LEGAL } from "@/lib/legal";

export const metadata: Metadata = { title: "Privacy · Taoleia" };

export default function Privacy() {
  return (
    <>
      <h1>Informativa sulla privacy</h1>
      <p>Ultimo aggiornamento: {LEGAL.updated}.</p>

      <h2>Chi tratta i dati</h2>
      <p>
        Titolare del trattamento è {LEGAL.controller}, P.IVA {LEGAL.vat}, {LEGAL.address}. Per qualsiasi richiesta sulla privacy scrivi a {LEGAL.email}.
      </p>

      <h2>Cosa raccogliamo e perché</h2>
      <ul>
        <li>
          <strong>Conversazioni con Taoleia.</strong> Le domande che scrivi o pronunci e le risposte di Taoleia sono salvate per far funzionare il servizio,
          migliorarne i contenuti e produrre statistiche aggregate per le attività partner. Non chiediamo il tuo nome e non associamo le conversazioni alla tua identità.
          Salviamo il tipo di dispositivo e browser; non salviamo il tuo indirizzo IP. Base giuridica: legittimo interesse a fornire e migliorare il servizio.
        </li>
        <li>
          <strong>Voce.</strong> Se usi il microfono, il riconoscimento vocale avviene nel tuo browser; a noi arriva solo il testo trascritto.
        </li>
        <li>
          <strong>Prenotazioni.</strong> Nome, email, telefono facoltativo, data, ora, numero di persone e note sono inviati alla struttura che vuoi prenotare,
          per gestire la tua richiesta. Base giuridica: esecuzione della tua richiesta e tuo consenso esplicito nel modulo. I dati personali delle prenotazioni sono cancellati 180 giorni dopo la data prenotata.
        </li>
        <li>
          <strong>Newsletter.</strong> La tua email e la lingua, con doppia conferma. Base giuridica: consenso, revocabile in ogni momento.
        </li>
        <li>
          <strong>Richieste delle attività</strong> dalla pagina <Link href="/per-le-attivita">Per le attività</Link>: dati di contatto della persona che scrive, per ricontattarla. Base giuridica: tua richiesta e consenso.
        </li>
      </ul>

      <h2>Chi ci aiuta a fornire il servizio</h2>
      <p>Usiamo fornitori che trattano dati per nostro conto, con accordi conformi al GDPR:</p>
      <ul>
        <li>OpenAI (risposte di Taoleia): riceve il testo delle conversazioni.</li>
        <li>ElevenLabs (voce di Taoleia): riceve il testo da leggere ad alta voce.</li>
        <li>Neon (database) e Vercel (hosting).</li>
        <li>Cloudinary (immagini delle attività), Open-Meteo (meteo, senza dati personali), il nostro provider email.</li>
      </ul>
      <p>
        Alcuni fornitori hanno sede negli Stati Uniti: i trasferimenti avvengono sulla base del Data Privacy Framework UE-USA o delle clausole contrattuali standard.
      </p>

      <h2>Per quanto tempo</h2>
      <ul>
        <li>Conversazioni: fino a 24 mesi, poi cancellate o rese anonime.</li>
        <li>Prenotazioni: dati personali cancellati 180 giorni dopo la data prenotata.</li>
        <li>Newsletter: fino alla disiscrizione.</li>
        <li>Richieste delle attività: fino a 24 mesi dall&apos;ultimo contatto.</li>
      </ul>

      <h2>I tuoi diritti</h2>
      <p>
        Puoi chiedere accesso, rettifica, cancellazione, limitazione, portabilità e opporti al trattamento scrivendo a {LEGAL.email}. Puoi anche proporre reclamo al Garante per la protezione dei dati personali (garanteprivacy.it).
      </p>

      <h2>Cookie</h2>
      <p>
        Taoleia non usa cookie di profilazione né di tracciamento pubblicitario. Dettagli nella <Link href="/cookie">pagina sui cookie</Link>.
      </p>
    </>
  );
}
