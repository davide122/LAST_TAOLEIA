"use client";

import { useState, useTransition } from "react";
import type { ActionState } from "./action-state";
import { askConfirm } from "./confirm";
import { Badge, Button, Notice } from "./ui";
import { activityReadiness, mapsLinkHasCoordinates, missingRequired, type ReadinessInput } from "@/lib/activity-readiness";

export type PublishProps = {
  published: boolean;
  /** Only administrators publish; editors see the checklist. */
  canPublish: boolean;
  /** Coordinates stored in the database (the Maps link is checked from the values). */
  hasStoredPosition: boolean;
  translations: string[];
  setPublished: (published: boolean) => Promise<ActionState>;
};

type Values = Omit<ReadinessInput, "hasPosition" | "translations"> & { google_maps_url: string | null };

/** Status box at the top of the card: draft or live, what is missing, publish / take out of the guide. */
export function PublishPanel({ published, canPublish, hasStoredPosition, translations, setPublished, values, dirty }: PublishProps & { values: Values; dirty: boolean }) {
  const [pending, start] = useTransition();
  const [result, setResult] = useState<ActionState | null>(null);
  const items = activityReadiness({ ...values, translations, hasPosition: hasStoredPosition || mapsLinkHasCoordinates(values.google_maps_url) });
  const missing = missingRequired(items);
  const ready = missing.length === 0;
  const recommended = items.filter((item) => !item.required && !item.ok);

  const run = (next: boolean) => start(async () => {
    setResult(null);
    if (!next && !await askConfirm({
      title: "Ritirare la scheda dalla guida?",
      message: "La scheda sparirà dalla guida e Taoleia non la userà più nelle risposte. Potrai ripubblicarla quando vuoi.",
      confirmLabel: "Ritira dalla guida", danger: true,
    })) return;
    if (next && !await askConfirm({
      title: "Pubblicare la scheda?",
      message: "Hai controllato che le informazioni siano vere e aggiornate? Da ora la vedranno i visitatori e Taoleia la userà per rispondere.",
      confirmLabel: "Sì, pubblica",
    })) return;
    setResult(await setPublished(next));
  });

  return (
    <section aria-labelledby="publish-status" className={`rounded-2xl p-4 ring-1 sm:p-5 ${published ? "bg-emerald-50 ring-emerald-900/15" : "bg-amber-50 ring-amber-900/15"}`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 id="publish-status" className="flex flex-wrap items-center gap-2 font-semibold text-lagoon-900">
            <Badge tone={published ? "good" : "warn"}>{published ? "Pubblicata" : "Bozza"}</Badge>
            {published ? "Visibile nella guida: Taoleia la usa per rispondere." : "Non visibile ai visitatori: Taoleia non la usa."}
          </h2>
          <p className="mt-1 text-sm text-lagoon-800">
            {published
              ? ready ? "Tutto in ordine." : "Attenzione: alla scheda manca qualcosa di importante. Completala qui sotto."
              : ready ? "La scheda ha tutto il necessario." : `Per pubblicare mancano ${missing.length === 1 ? "un'informazione" : `${missing.length} informazioni`}.`}
            {!canPublish && !published && " Un amministratore la verificherà e la pubblicherà."}
          </p>
        </div>
        {canPublish && (published
          ? <Button variant="ghost" disabled={pending} onClick={() => run(false)}>{pending ? "Attendi…" : "Ritira dalla guida"}</Button>
          : <Button variant="accent" disabled={pending || !ready || dirty} onClick={() => run(true)}
              title={dirty ? "Salva prima le modifiche" : ready ? undefined : "Completa prima le informazioni mancanti"}>
              {pending ? "Pubblicazione…" : "Pubblica"}
            </Button>)}
      </div>

      {canPublish && !published && dirty && ready && <p className="mt-2 text-sm text-amber-900">Hai modifiche non salvate: salva prima di pubblicare.</p>}
      {result?.message && <div className="mt-3"><Notice tone={result.ok ? "success" : "error"}>{result.message}</Notice></div>}

      {(missing.length > 0 || recommended.length > 0) && (
        <ul className="mt-3 grid gap-1.5 text-sm">
          {missing.map((item) => (
            <li key={item.key} className="flex gap-2">
              <span aria-hidden className="font-bold text-red-700">✕</span>
              <span><a href={`#${item.section}`} className="font-medium underline">{item.label}</a> <span className="text-lagoon-800">— {item.help}</span> <span className="sr-only">(obbligatorio)</span></span>
            </li>
          ))}
          {recommended.map((item) => (
            <li key={item.key} className="flex gap-2 text-lagoon-800">
              <span aria-hidden className="text-amber-700">○</span>
              <span><a href={`#${item.section}`} className="underline">{item.label}</a> (consigliato) — {item.help}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
