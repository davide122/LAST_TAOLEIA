import Image from "next/image";
import { Landing, LandingAction, LandingContact, landingMetadata } from "@/features/landings/Landing";
import styles from "@/features/landings/landing.module.css";

export const metadata = landingMetadata(
  "/esperienze",
  "Tour ed esperienze a Taormina · Diventa partner Taoleia",
  "Proponi tour, escursioni e degustazioni a chi chiede cosa fare a Taormina. Ricevi prenotazioni dalla chat con commissione o quota stagionale.",
);

const benefits = [
  ["Dashboard riservata", "Segui le aperture della tua scheda e scopri quali domande portano i visitatori alla tua esperienza."],
  ["Prenotazioni dalla chat", "Le richieste arrivano via email e in dashboard, dove puoi gestirle e confermarle."],
  ["Offerte e coupon", "Mostra sulla scheda una promozione o un codice da usare secondo le condizioni che indichi."],
  ["Report mensile", "Rivedi le aperture della scheda e le domande dei viaggiatori in un riepilogo da condividere."],
];

const plans = [
  ["Base", "Per presentare la tua esperienza con una scheda in cinque lingue."],
  ["Plus", "Per chi vuole gestire le richieste dalla chat e promuovere le proprie offerte."],
  ["Partner", "Per gli operatori che vogliono presentare più esperienze e concordare una formula su misura."],
];

export default function ExperiencesPage() {
  return (
    <Landing>
      <section className={styles.hero}>
        <div className={`${styles.wrap} ${styles.heroGrid}`}>
          <div>
            <p className={styles.eyebrow}>Per gli operatori di esperienze</p>
            <h1 className={styles.title}>«Cosa posso <em>fare oggi?</em>»</h1>
            <p className={styles.intro}>
              Quando qualcuno lo chiede a Taoleia, la tua esperienza può comparire tra i suggerimenti,
              con una scheda e un modulo di prenotazione in chat.
            </p>
            <p className="mt-3">Tour in barca, escursioni sull’Etna, corsi di cucina e degustazioni.</p>
            <LandingAction href="#contatto">Proponi un’esperienza</LandingAction>
          </div>
          <figure>
            <div className={styles.artFrame}>
              <Image
                src="/landings/costa-ionica.webp"
                alt="Barca di legno nell’acqua turchese di una baia rocciosa"
                fill
                sizes="(min-width: 82rem) 540px, (min-width: 52rem) 44vw, 90vw"
                loading="eager"
                fetchPriority="high"
              />
            </div>
            <figcaption className={styles.artCredit}>Illustrazione ispirata alla costa ionica</figcaption>
          </figure>
        </div>
      </section>

      <section className={`${styles.section} ${styles.tinted}`}>
        <div className={`${styles.wrap} ${styles.split} ${styles.reveal}`}>
          <div>
            <h2 className={styles.heading}>Dalla conversazione alla prenotazione.</h2>
            <p className={styles.intro}>Taoleia propone attività pertinenti alla domanda. Il viaggiatore può aprire la scheda e inviare la richiesta direttamente in chat.</p>
          </div>
          <figure className={styles.thread}>
            <figcaption className={styles.eyebrow}>Esempio di conversazione</figcaption>
            <p className={`${styles.bubble} ${styles.guest}`}><strong>Ospite</strong><br />Cosa posso fare oggi? Vorrei uscire in barca.</p>
            <p className={styles.bubble}><strong>Taoleia</strong><br />Ti suggerisco un giro in barca lungo la costa. Vuoi vedere i dettagli e chiedere un posto?</p>
            <div className={styles.bookingPreview}>
              <strong>Giro in barca lungo la costa</strong>
              <p>Richiesta di prenotazione</p>
              <p className={styles.bookingFields}><span>Data</span><span>Ora</span><span>Partecipanti</span></p>
            </div>
          </figure>
        </div>
      </section>

      <section className={`${styles.section} ${styles.dark}`}>
        <div className={`${styles.wrap} ${styles.reveal}`}>
          <h2 className={styles.heading}>Cosa riceve il partner</h2>
          <ul className={styles.features} role="list">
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
        <div className={`${styles.wrap} ${styles.reveal}`}>
          <h2 className={styles.heading}>Scegli come partecipare.</h2>
          <p className={styles.intro}>Commissione per prenotazione oppure quota stagionale, secondo la formula concordata.</p>
          <p className={`mt-3 ${styles.price}`}>da 290 € a stagione</p>
          <ul className={styles.plans} role="list">
            {plans.map(([name, detail]) => (
              <li key={name} className={name === "Plus" ? `${styles.plan} ${styles.planFeatured}` : styles.plan}>
                <h3 className={styles.subheading}>{name}</h3>
                <p>{detail}</p>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <LandingContact type="tour" title="Raccontaci la tua esperienza">
        Ti ricontattiamo per vedere come presentarla ai viaggiatori e scegliere la formula più adatta.
      </LandingContact>
    </Landing>
  );
}
