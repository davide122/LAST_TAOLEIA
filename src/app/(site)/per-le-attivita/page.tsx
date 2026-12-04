import type { Metadata } from "next";
import Link from "next/link";
import { publicStats } from "@/server/leads";
import { LeadForm } from "./LeadForm";

export const metadata: Metadata = {
  title: "Per le attività · Taoleia",
  description:
    "Fai trovare la tua attività ai turisti che chiedono a Taoleia dove mangiare, cosa vedere e cosa fare a Taormina. Scheda multilingue, audioguida, mappa, prenotazioni e statistiche.",
};

// Live numbers, refreshed at most once an hour.
export const revalidate = 3600;

const fmt = (n: number) => new Intl.NumberFormat("it-IT").format(n);

export default async function ForBusinesses() {
  const stats = await publicStats();

  return (
    <main className="min-h-dvh bg-sand-50 text-lagoon-900">
      {/* Hero */}
      <section className="relative overflow-hidden bg-lagoon-950 text-sand-50">
        <div aria-hidden className="absolute inset-0">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/sfondo-blur.webp" alt="" className="size-full object-cover opacity-40" />
          <div className="absolute inset-0 bg-gradient-to-r from-lagoon-950 via-lagoon-950/90 to-lagoon-950/40" />
        </div>
        <div className="relative mx-auto grid max-w-6xl items-center gap-10 px-6 py-16 md:grid-cols-[1.2fr_1fr] md:py-24">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.25em] text-terracotta-400">Taoleia per le attività</p>
            <h1 className="mt-4 font-display text-4xl leading-[1.05] sm:text-6xl">
              Quando un turista chiede dove andare, la risposta può essere <span className="text-terracotta-400">la tua attività</span>.
            </h1>
            <p className="mt-6 max-w-xl text-lg text-sand-100/85">
              Taoleia è la concierge virtuale di Taormina: risponde a voce, in cinque lingue, a chi cerca dove mangiare, cosa vedere e cosa fare.
              Con Taoleia la tua attività appare al momento giusto, con foto, audioguida, mappa e prenotazione diretta.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <a href="#contatto" className="rounded-full bg-terracotta-600 px-6 py-3 font-medium text-white transition hover:bg-terracotta-700">
                Voglio entrare in Taoleia
              </a>
              <Link href="/" className="rounded-full px-6 py-3 font-medium text-sand-50 ring-1 ring-sand-50/30 transition hover:bg-sand-50/10">
                Prova Taoleia
              </Link>
            </div>
          </div>
          <div className="relative mx-auto w-full max-w-sm">
            <div className="overflow-hidden rounded-[2rem] shadow-2xl shadow-black/50 ring-1 ring-sand-50/10">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/taoleia-rest-hd.webp?v=2" alt="Taoleia, la concierge virtuale di Taormina" className="aspect-[4/5] w-full object-cover object-top" />
            </div>
            <div className="absolute -bottom-6 -left-6 max-w-[15rem] rounded-2xl bg-sand-50 p-4 text-lagoon-900 shadow-xl">
              <p className="text-xs text-lagoon-700">Un turista chiede</p>
              <p className="font-medium">«Dove posso cenare stasera con vista sul mare?»</p>
            </div>
          </div>
        </div>
      </section>

      {/* Live numbers */}
      <section aria-label="Taoleia in numeri" className="border-b border-lagoon-900/10 bg-white">
        <dl className="mx-auto flex max-w-6xl flex-wrap justify-between gap-6 px-6 py-10">
          {(
            [
              [stats.conversations, "conversazioni con i turisti", 100],
              [stats.questions, "domande ricevute", 100],
              // Card opens are only tracked since the new version: shown once the number speaks for itself.
              [stats.cardsOpened, "schede aperte", 500],
              [stats.places, "luoghi in guida", 10],
            ] as const
          )
            .filter(([value, , min]) => value >= min)
            .map(([value, label]) => [fmt(value), label])
            .concat([["5", "lingue: IT, EN, FR, ES, DE"]])
            .map(([value, label]) => (
            <div key={label}>
              <dt className="sr-only">{label}</dt>
              <dd className="font-display text-3xl text-lagoon-900 sm:text-4xl">{value}</dd>
              <dd className="mt-1 text-sm text-lagoon-700">{label}</dd>
            </div>
          ))}
        </dl>
      </section>

      {/* How it works */}
      <section className="mx-auto max-w-6xl px-6 py-16">
        <h2 className="font-display text-3xl sm:text-4xl">Come funziona</h2>
        <ol className="mt-10 grid gap-6 md:grid-cols-3">
          {[
            ["Il turista chiede", "A voce o per iscritto, nella sua lingua: «dove mangio il pesce?», «cosa vedo in un giorno?», «un posto romantico per stasera»."],
            ["Taoleia ti propone", "Tra i luoghi pertinenti, suggerisce la tua attività con naturalezza e apre la tua scheda: foto, descrizione, orari, audioguida, mappa."],
            ["Il cliente arriva", "Ti chiama, ti raggiunge con le indicazioni o prenota direttamente dalla chat. Tu ricevi la richiesta per email e nella tua area riservata."],
          ].map(([title, text], i) => (
            <li key={title} className="rounded-3xl bg-white p-6 shadow-sm ring-1 ring-lagoon-900/5">
              <span className="grid size-10 place-items-center rounded-full bg-terracotta-600 font-display text-lg text-white">{i + 1}</span>
              <h3 className="mt-4 text-lg font-semibold">{title}</h3>
              <p className="mt-2 text-lagoon-800">{text}</p>
            </li>
          ))}
        </ol>
      </section>

      {/* What you get */}
      <section className="bg-lagoon-900 text-sand-50">
        <div className="mx-auto max-w-6xl px-6 py-16">
          <h2 className="font-display text-3xl sm:text-4xl">Cosa ottieni</h2>
          <ul className="mt-10 grid gap-x-10 gap-y-8 sm:grid-cols-2 lg:grid-cols-3">
            {[
              ["Una scheda curata in 5 lingue", "Testi, foto ottimizzate e dettagli pratici, tradotti e rivisti dalla nostra redazione."],
              ["L'audioguida con la voce di Taoleia", "Il racconto della tua attività, ascoltabile in ogni lingua con un tocco."],
              ["Mappa e itinerari", "La tua attività sulla mappa di Taormina e, quando ha senso, dentro gli itinerari a piedi."],
              ["Prenotazioni dirette", "Il turista prenota dalla conversazione; tu confermi dalla tua area riservata o via email."],
              ["Statistiche vere", "Quante volte la tua scheda è stata aperta, come ti posizioni nella tua categoria, cosa chiedevano i turisti."],
              ["Report mensile", "Un riepilogo pronto da stampare o condividere, con aperture, domande e periodo coperto."],
            ].map(([title, text]) => (
              <li key={title}>
                <h3 className="text-lg font-semibold text-terracotta-400">{title}</h3>
                <p className="mt-2 text-sand-100/85">{text}</p>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* Transparency */}
      <section className="mx-auto max-w-4xl px-6 py-16 text-center">
        <h2 className="font-display text-3xl sm:text-4xl">Pertinenza prima di tutto</h2>
        <p className="mx-auto mt-4 max-w-2xl text-lg text-lagoon-800">
          Taoleia suggerisce sempre luoghi pertinenti a ciò che il turista chiede. Le attività partner hanno la precedenza tra le scelte
          ugualmente adatte, e sono indicate in modo trasparente. È questo che rende i suggerimenti credibili, e la tua presenza preziosa.
        </p>
        <Link href="/come-funziona" className="mt-6 inline-block font-medium text-terracotta-600 hover:underline">
          Come sceglie Taoleia →
        </Link>
      </section>

      {/* Plans */}
      <section className="bg-white">
        <div className="mx-auto max-w-6xl px-6 py-16">
          <h2 className="font-display text-3xl sm:text-4xl">Tre modi per esserci</h2>
          <div className="mt-10 grid gap-6 lg:grid-cols-3">
            {[
              {
                name: "Base",
                lead: "Per essere trovati, sempre.",
                items: ["Scheda completa in 5 lingue", "Foto e dettagli pratici", "Presenza sulla mappa", "Area riservata con statistiche"],
                featured: false,
              },
              {
                name: "Plus",
                lead: "Per essere scelti.",
                items: [
                  "Tutto il piano Base",
                  "Precedenza tra i suggerimenti pertinenti",
                  "Offerte esclusive sulla tua scheda",
                  "Report mensile",
                ],
                featured: true,
              },
              {
                name: "Partner",
                lead: "Per ricevere clienti, anche già prenotati.",
                items: [
                  "Tutto il piano Plus",
                  "Prenotazioni dirette dalla chat",
                  "Audioguida con la voce di Taoleia",
                  "Massima visibilità",
                ],
                featured: false,
              },
            ].map((plan) => (
              <div
                key={plan.name}
                className={`rounded-3xl p-8 ${plan.featured ? "bg-lagoon-950 text-sand-50 shadow-2xl ring-2 ring-terracotta-500" : "bg-sand-100"}`}
              >
                <p className={`text-sm font-semibold uppercase tracking-widest ${plan.featured ? "text-terracotta-400" : "text-terracotta-600"}`}>{plan.name}</p>
                <p className="mt-2 font-display text-2xl">{plan.lead}</p>
                <ul className="mt-6 space-y-3">
                  {plan.items.map((item) => (
                    <li key={item} className="flex gap-3">
                      <span aria-hidden className={plan.featured ? "text-terracotta-400" : "text-terracotta-600"}>✓</span>
                      {item}
                    </li>
                  ))}
                </ul>
                <p className={`mt-6 text-sm ${plan.featured ? "text-sand-100/70" : "text-lagoon-700"}`}>Prezzo su richiesta, per la stagione.</p>
              </div>
            ))}
          </div>
          <p className="mt-8 text-center text-lagoon-700">
            Hai un hotel o un B&amp;B? C’è il piano <Link href="/hotel" className="font-medium text-terracotta-600 hover:underline">QR Hotel</Link>: Taoleia come concierge per i tuoi ospiti.
          </p>
        </div>
      </section>

      {/* Contact */}
      <section id="contatto" className="mx-auto max-w-3xl scroll-mt-8 px-6 py-16">
        <h2 className="font-display text-3xl sm:text-4xl">Parliamone</h2>
        <p className="mt-3 text-lagoon-800">Lasciaci i tuoi riferimenti: ti ricontattiamo per mostrarti Taoleia e preparare la tua scheda.</p>
        <div className="mt-8">
          <LeadForm />
        </div>
      </section>

      <footer className="border-t border-lagoon-900/10 py-8 text-center text-sm text-lagoon-700">
        Taoleia · That&apos;s Taormina · <Link href="/" className="hover:underline">Prova Taoleia</Link> ·{" "}
        <Link href="/hotel" className="hover:underline">Hotel e ospitalità</Link> ·{" "}
        <Link href="/esperienze" className="hover:underline">Tour ed esperienze</Link> ·{" "}
        <Link href="/visit" lang="en" className="hover:underline">Taormina guide</Link> ·{" "}
        <Link href="/come-funziona" className="hover:underline">Come sceglie Taoleia</Link> ·{" "}
        <Link href="/termini-partner" className="hover:underline">Condizioni per i partner</Link> ·{" "}
        <Link href="/privacy" className="hover:underline">Privacy</Link> ·{" "}
        <a href="https://davidemarchica.it/servizi/intelligenza-artificiale-agrigento/" target="_blank" rel="noopener" className="hover:underline">
          Realizzato da Davide Marchica
        </a>
      </footer>
    </main>
  );
}
