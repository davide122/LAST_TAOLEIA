import Link from "next/link";
import { LEGAL } from "@/lib/legal";

export default function LegalLayout({ children }: { children: React.ReactNode }) {
  return (
    <main className="min-h-dvh bg-sand-50 text-lagoon-900">
      <div className="mx-auto max-w-3xl px-6 py-12">
        <Link href="/" className="font-display text-2xl">Taoleia</Link>
        {LEGAL.isDraft && (
          <p role="note" className="mt-6 rounded-2xl bg-amber-50 p-4 text-sm text-amber-900 ring-1 ring-amber-200">
            Bozza: testo da completare con i dati societari e da verificare con un consulente legale prima della pubblicazione.
          </p>
        )}
        <article className="legal mt-8 space-y-4 leading-relaxed [&_h1]:font-display [&_h1]:text-3xl [&_h2]:mt-8 [&_h2]:text-xl [&_h2]:font-semibold [&_li]:ml-5 [&_li]:list-disc [&_a]:text-terracotta-600 [&_a]:underline">
          {children}
        </article>
        <nav className="mt-12 flex flex-wrap gap-4 border-t border-lagoon-900/10 pt-6 text-sm text-lagoon-700">
          <Link href="/privacy">Privacy</Link>
          <Link href="/cookie">Cookie</Link>
          <Link href="/termini-partner">Condizioni per i partner</Link>
          <Link href="/come-funziona">Come sceglie Taoleia</Link>
        </nav>
      </div>
    </main>
  );
}
