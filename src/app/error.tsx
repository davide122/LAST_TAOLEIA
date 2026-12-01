"use client";

import Link from "next/link";
import { useEffect } from "react";

export default function ErrorPage({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    // The digest matches the server-side log entry; details never reach the browser in production.
    console.error("[page error]", error instanceof Error ? (error as Error & { digest?: string }).digest ?? error.message : error);
  }, [error]);

  return (
    <main className="grid min-h-dvh place-items-center bg-lagoon-950 p-8 text-center text-sand-50">
      <div className="max-w-md space-y-5">
        <p className="font-display text-4xl">Taoleia</p>
        <h1 className="font-display text-2xl">Qualcosa non è andato come previsto.</h1>
        <p className="text-sand-100/80">Riprova tra un istante: di solito basta.</p>
        <p lang="en" className="text-sm text-sand-100/60">Something went wrong. Please try again in a moment.</p>
        <div className="flex flex-wrap justify-center gap-3">
          <button type="button" onClick={() => retry()} className="rounded-full bg-terracotta-600 px-6 py-3 font-medium text-white transition hover:bg-terracotta-700">
            Riprova
          </button>
          <Link href="/" className="rounded-full px-6 py-3 font-medium ring-1 ring-sand-50/30 transition hover:bg-sand-50/10">
            Torna all&apos;inizio
          </Link>
        </div>
      </div>
    </main>
  );
}
