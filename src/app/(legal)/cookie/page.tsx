import type { Metadata } from "next";
import { LEGAL } from "@/lib/legal";

export const metadata: Metadata = { title: "Cookie · Taoleia" };

export default function Cookies() {
  return (
    <>
      <h1>Cookie e memoria del browser</h1>
      <p>Ultimo aggiornamento: {LEGAL.updated}.</p>
      <p>
        Taoleia <strong>non usa cookie di profilazione, pubblicità o analisi di terze parti</strong>. Per questo non ti chiediamo un consenso ai cookie:
        usiamo solo strumenti tecnici, necessari al funzionamento.
      </p>
      <h2>Cosa salviamo sul tuo dispositivo</h2>
      <ul>
        <li><strong>Lingua scelta e voce attiva o disattivata</strong> (memoria locale del browser), per ricordare le tue preferenze.</li>
        <li><strong>Identificativo della conversazione</strong> (memoria di sessione), per continuare la chat se ricarichi la pagina. Si cancella chiudendo la scheda.</li>
        <li><strong>Provenienza</strong> (memoria di sessione), se arrivi da un QR code di un hotel o di un infopoint.</li>
        <li><strong>Copie dei file dell&apos;app</strong> (service worker), per caricare Taoleia più velocemente e mostrare una pagina se sei offline.</li>
        <li><strong>Cookie di accesso</strong>, solo per lo staff e i partner che entrano nelle aree riservate.</li>
      </ul>
      <h2>Come cancellarli</h2>
      <p>Puoi cancellare questi dati in qualsiasi momento dalle impostazioni del tuo browser, alla voce dati dei siti.</p>
    </>
  );
}
