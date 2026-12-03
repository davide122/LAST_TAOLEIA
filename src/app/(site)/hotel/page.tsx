import Image from "next/image";
import { Landing, LandingAction, LandingContact, landingMetadata } from "@/features/landings/Landing";
import styles from "@/features/landings/landing.module.css";

export const metadata = landingMetadata(
  "/hotel",
  "Concierge digitale per hotel e B&B a Taormina · Taoleia",
  "Una concierge in cinque lingue, 24 ore su 24. Dai ai tuoi ospiti consigli, itinerari e prenotazioni con il QR della tua struttura.",
);

const steps = [
  ["Esponi il tuo QR", "Mettilo in camera, alla reception o nella guida di benvenuto. Gli ospiti lo aprono dal proprio telefono."],
  ["L’ospite parla con Taoleia", "Può scrivere o parlare nella sua lingua. Taoleia risponde anche a voce, con il suo avatar."],
  ["Dal consiglio al prossimo passo", "La chat apre schede con foto e orari, mostra percorsi e raccoglie richieste di prenotazione."],
];

const benefits = [
  ["Meno domande al banco", "Dove cenare, come arrivare al mare, cosa fare stasera. Taoleia risponde anche quando la reception è chiusa."],
  ["Un’attenzione che gli ospiti ricordano", "Consigli nella loro lingua e meno attese migliorano il soggiorno e possono riflettersi nelle recensioni."],
  ["Un QR per la tua struttura", "Controlla conversazioni, domande e schede aperte dal tuo QR, con statistiche aggiornate sugli ultimi 30 giorni."],
];

export default function HotelPage() {
  return (
    <Landing>
      <section className={styles.hero}>
        <div className={`${styles.wrap} ${styles.heroGrid}`}>
          <div>
            <p className={styles.eyebrow}>Per hotel, B&amp;B e case vacanze</p>
            <h1 className={styles.title}>Una concierge, <em>sempre con i tuoi ospiti.</em></h1>
            <p className={styles.intro}>
              In cinque lingue, 24 ore su 24, senza costi di personale. Con un QR della tua struttura, Taoleia accompagna
              i tuoi ospiti alla scoperta di Taormina.
            </p>
            <LandingAction href="#contatto">Richiedi una demo</LandingAction>
          </div>
          <div className={styles.hotelArt}>
            <div className={styles.portrait}>
              <Image
                src="/taoleia-rest-hd.webp"
                alt="Ritratto di Taoleia, la concierge virtuale"
                fill
                unoptimized
                loading="eager"
                fetchPriority="high"
              />
            </div>
            <figure className={styles.phone}>
              <figcaption>Esempio di chat</figcaption>
              <p lang="en" className={`${styles.bubble} ${styles.guest}`}>Guest: How do I get to Isola Bella?</p>
              <p lang="en" className={styles.bubble}>Taoleia: Take the cable car to Mazzarò. It’s a short walk from there.</p>
              <p lang="en" className={styles.phoneCard}>Isola Bella <span aria-hidden="true">↗</span></p>
            </figure>
          </div>
        </div>
      </section>

      <section className={styles.section}>
        <div className={`${styles.wrap} ${styles.reveal}`}>
          <h2 className={styles.heading}>Come funziona</h2>
          <ol className={styles.steps} role="list">
            {steps.map(([title, detail], index) => (
              <li key={title}>
                <span aria-hidden="true" className={styles.stepNumber}>{String(index + 1).padStart(2, "0")}</span>
                <h3 className={styles.subheading}>{title}</h3>
                <p>{detail}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className={`${styles.section} ${styles.dark}`}>
        <div className={`${styles.wrap} ${styles.reveal}`}>
          <h2 className={styles.heading}>Più tempo per accogliere.</h2>
          <ul className={`${styles.features} ${styles.threeColumns}`} role="list">
            {benefits.map(([title, detail]) => (
              <li key={title}>
                <h3 className={styles.subheading}>{title}</h3>
                <p>{detail}</p>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className={styles.section}>
        <div className={`${styles.wrap} ${styles.faq} ${styles.reveal}`}>
          <h2 className={styles.heading}>Domande frequenti</h2>
          <details>
            <summary>In quali lingue risponde Taoleia?</summary>
            <p>Italiano, inglese, francese, spagnolo e tedesco, sia in chat sia a voce.</p>
          </details>
          <details>
            <summary>Come gestite la privacy e il GDPR?</summary>
            <p>
              Per una domanda in chat non serve un account. La struttura riceve statistiche aggregate sul proprio QR.
              I recapiti inseriti per una prenotazione vengono condivisi con chi gestisce quella richiesta.
              L’<a href="/privacy">informativa sulla privacy</a> descrive finalità, tempi di conservazione e diritti.
            </p>
          </details>
          <details>
            <summary>Quanto costa per la struttura?</summary>
            <p>Il costo del servizio dipende dalla formula e dalla durata. Durante la demo ti prepariamo una proposta per la tua struttura.</p>
          </details>
          <details>
            <summary>Se Taoleia non conosce la risposta?</summary>
            <p>Può dirti quando un’informazione manca. Per domande su check-in, servizi o regole della struttura, il riferimento resta la reception o il tuo host.</p>
          </details>
        </div>
      </section>

      <LandingContact type="hotel" title="Porta Taoleia nella tua struttura">
        Lasciaci i tuoi recapiti e ti mostriamo come funziona il QR per i tuoi ospiti.
      </LandingContact>
    </Landing>
  );
}
