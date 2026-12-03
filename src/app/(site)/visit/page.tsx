import type { Metadata } from "next";
import Image from "next/image";
import { Landing, LandingAction, landingMetadata } from "@/features/landings/Landing";
import styles from "@/features/landings/landing.module.css";
import { LANGUAGES, LANGUAGE_NAMES } from "@/lib/i18n";
import { siteUrl } from "@/lib/site";

const baseMetadata = landingMetadata(
  "/visit",
  "Taormina Guide · What to Do in Taormina | Taoleia",
  "Find things to do in Taormina with Taoleia, your free voice guide. Ask about beaches, Sicilian food, Mount Etna, tonight’s events, itineraries and bookings.",
  "en",
);

export const metadata: Metadata = {
  ...baseMetadata,
  alternates: {
    ...baseMetadata.alternates,
    languages: {
      ...Object.fromEntries(LANGUAGES.map((lang) => [lang, `${siteUrl()}/?lang=${lang}`])),
      "x-default": `${siteUrl()}/visit`,
    },
  },
};

const topics = [
  ["Sights & stories", "Find the Ancient Theatre, viewpoints and winding lanes. Open a place card for practical details."],
  ["Sicilian food", "Ask where to try granita, find a seafood lunch or book dinner."],
  ["Beaches", "Compare Isola Bella and Mazzarò and get directions down to the coast."],
  ["Mount Etna", "Explore excursion ideas and find out which trips suit the time you have."],
  ["Tonight’s events", "See what’s on in Taormina tonight, from concerts to local celebrations."],
  ["Itineraries & bookings", "Ask for a route that fits your day and request a booking in chat where available."],
];

const questions = [
  "What can I do in Taormina today?",
  "How do I get to Isola Bella?",
  "Where can I eat Sicilian food?",
  "What’s on tonight in Taormina?",
  "Plan a half-day trip to Mount Etna.",
];

export default function VisitPage() {
  return (
    <Landing language="en">
      <section className={styles.hero}>
        <div className={`${styles.wrap} ${styles.heroGrid}`}>
          <div>
            <p className={styles.eyebrow}>Your Taormina guide</p>
            <h1 className={styles.title}>What to do <em>in Taormina.</em></h1>
            <p className={styles.intro}>
              Ask Taoleia where to swim, what to see or where to go tonight. She’s your free voice guide
              to Taormina, from the lanes of the old town to the Ionian coast.
            </p>
            <LandingAction href="/">Talk to Taoleia</LandingAction>
          </div>
          <figure>
            <div className={`${styles.artFrame} ${styles.visitArt}`}>
              <Image
                src="/landings/taormina-illustration.webp"
                alt="Terracotta rooftops on a hillside overlooking the Ionian Sea"
                fill
                sizes="(min-width: 82rem) 540px, (min-width: 52rem) 44vw, 90vw"
                loading="eager"
                fetchPriority="high"
              />
            </div>
            <figcaption className={styles.artCredit}>Illustration inspired by Taormina</figcaption>
          </figure>
        </div>
      </section>

      <section id="questions" className={`${styles.section} ${styles.tinted}`}>
        <div className={`${styles.wrap} ${styles.reveal}`}>
          <h2 className={styles.heading}>Start with a question.</h2>
          <p className={styles.intro}>Pick a question to send it to Taoleia in English.</p>
          <ul className={styles.questions} role="list">
            {questions.map((question) => (
              <li key={question}>
                <a href={`/?q=${encodeURIComponent(question)}&lang=en`}>{question} <span aria-hidden="true">↗</span></a>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className={styles.section}>
        <div className={`${styles.wrap} ${styles.reveal}`}>
          <h2 className={styles.heading}>Find what fits your day.</h2>
          <ul className={`${styles.features} ${styles.threeColumns}`} role="list">
            {topics.map(([title, detail]) => (
              <li key={title}>
                <h3 className={styles.subheading}>{title}</h3>
                <p>{detail}</p>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className={`${styles.section} ${styles.dark}`}>
        <div className={`${styles.wrap} ${styles.reveal}`}>
          <h2 className={styles.heading}>Speak or type in your language.</h2>
          <ul className={styles.languages} role="list">
            {LANGUAGES.map((lang) => (
              <li key={lang}><a href={`/?lang=${lang}`} lang={lang} hrefLang={lang}>{LANGUAGE_NAMES[lang]}</a></li>
            ))}
          </ul>
          <div className={styles.privacy}>
            <h3 className={styles.subheading}>Privacy</h3>
            <p>
              You can talk to Taoleia without creating an account. We keep chat transcripts to run and improve the service.
              Booking contact details are shared with the business handling your request.
              Read the <a href="/privacy" hrefLang="it">privacy notice (Italian)</a>.
            </p>
          </div>
        </div>
      </section>
    </Landing>
  );
}
