import type { Metadata } from "next";

export const metadata: Metadata = { title: "Offline · Taoleia", robots: { index: false } };

export default function Offline() {
  return (
    <main className="grid min-h-dvh place-items-center bg-lagoon-950 p-8 text-center text-sand-50">
      <div className="max-w-sm space-y-4">
        <p className="font-display text-4xl">Taoleia</p>
        <p lang="it">Sei offline. Taoleia ha bisogno di internet per risponderti: riprova appena torna il segnale.</p>
        <p lang="en" className="text-sand-100/70">You&apos;re offline. Taoleia needs a connection to answer: try again once you&apos;re back online.</p>
        {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- a full reload is the point: client navigation cannot work offline */}
        <a href="/" className="inline-block rounded-full bg-terracotta-500 px-6 py-3 font-medium text-white">Riprova · Retry</a>
      </div>
    </main>
  );
}
