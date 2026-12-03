import Link from "next/link";
import { HOW_IT_WORKS, LANGUAGES, LANGUAGE_NAMES, NEWSLETTER, toLang } from "@/lib/i18n";

export default async function HowItWorks({ searchParams }: { searchParams: Promise<{ lang?: string | string[] }> }) {
  const lang = toLang((await searchParams).lang);
  const copy = HOW_IT_WORKS[lang];
  return (
    <main lang={lang} className="mx-auto max-w-2xl px-6 py-12 sm:py-18">
      <Link href="/" className="text-sm text-sand-100/80 underline">← {NEWSLETTER[lang].back}</Link>
      <h1 className="mt-7 font-display text-4xl leading-tight">{copy.title}</h1>
      <div className="mt-6 space-y-4 leading-relaxed text-sand-100">{copy.paragraphs.map((text) => <p key={text}>{text}</p>)}</div>
      <section id="fonti" lang="it" className="mt-10 space-y-3 border-t border-sand-50/20 pt-6 text-sm leading-relaxed text-sand-100/85">
        <h2 className="font-display text-2xl text-sand-50">TaoleiaBot e le fonti</h2>
        <p>
          Una volta al giorno TaoleiaBot legge i feed RSS pubblici di alcune testate locali e degli enti culturali di Taormina,
          solo dove il robots.txt del sito lo consente. Conserva titolo, data e link, per segnalare allo staff eventi e avvisi utili ai
          visitatori. Non copia testi né immagini: ogni evento viene controllato da una persona e rimanda sempre alla fonte.
        </p>
        <p>
          Se gestisci un sito e preferisci non essere letto, aggiungi <code>User-agent: TaoleiaBot</code> e <code>Disallow: /</code> al
          tuo robots.txt, oppure scrivici: smettiamo subito.
        </p>
        <p lang="en" className="text-sand-100/60">
          TaoleiaBot reads public RSS feeds once a day, honours robots.txt and stores only headlines, dates and links. To opt out, disallow
          “TaoleiaBot” in robots.txt.
        </p>
      </section>
      <nav className="mt-8 flex flex-wrap gap-3 border-t border-sand-50/20 pt-5">
        {LANGUAGES.map((language) => <Link key={language} href={`?lang=${language}`} hrefLang={language} lang={language}
          aria-current={language === lang ? "page" : undefined}
          className={`rounded-full px-3 py-1 text-sm ${language === lang ? "bg-sand-50 text-lagoon-900" : "ring-1 ring-sand-50/25 hover:bg-sand-50/10"}`}
        >{LANGUAGE_NAMES[language]}</Link>)}
      </nav>
    </main>
  );
}
