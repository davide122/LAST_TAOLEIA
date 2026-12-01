import Link from "next/link";

export default function NotFound() {
  return (
    <main className="grid min-h-dvh place-items-center bg-lagoon-950 p-8 text-center text-sand-50">
      <div className="max-w-md space-y-5">
        <p className="font-display text-4xl">Taoleia</p>
        <h1 className="font-display text-2xl">Questa strada non porta da nessuna parte.</h1>
        <p className="text-sand-100/80">
          Anche a Taormina capita di perdersi tra i vicoli. La pagina che cerchi non esiste, ma Taoleia sa dove portarti.
        </p>
        <p lang="en" className="text-sm text-sand-100/60">This page does not exist. Taoleia knows where to take you.</p>
        <Link href="/" className="inline-block rounded-full bg-terracotta-500 px-6 py-3 font-medium text-white transition hover:bg-terracotta-600">
          Torna da Taoleia
        </Link>
      </div>
    </main>
  );
}
