"use client";

import { imageUrl } from "@/lib/image-url";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useOptimistic, useRef, useState, useTransition } from "react";
import { Badge, Button, formatDate, inputClass } from "@/features/admin/ui";
import { useToast } from "@/features/admin/ActionToast";
import { askConfirm } from "@/features/admin/confirm";
import { SponsorshipBadge } from "@/features/admin/SponsorshipBadge";
import type { ActivityListItem } from "@/server/admin/activities";
import { bulkTranslateActivityAction, changeActivityCategoryAction, resolveActivityPositionAction } from "./actions";

const languages = ["en", "fr", "es", "de"] as const;

export function ActivityTable({ items, categories, showSponsorship }: {
  items: ActivityListItem[]; categories: string[]; showSponsorship: boolean;
}) {
  const router = useRouter();
  const toast = useToast();
  const [selected, setSelected] = useState<number[]>([]);
  const [category, setCategory] = useState("");
  const [job, start] = useTransition();
  const [progress, setProgress] = useState("");
  const [errors, setErrors] = useState<string[]>([]);
  const [kind, setKind] = useState<"category" | "translation" | "position">();
  const [visibleItems, updateCategory] = useOptimistic(items, (rows, patch: { ids: number[]; category: string }) =>
    rows.map((row) => patch.ids.includes(row.id) ? { ...row, category: patch.category } : row),
  );
  const cancel = useRef(false);

  const selection = items.filter((item) => selected.includes(item.id));
  const all = items.length > 0 && selection.length === items.length;

  async function run(kind: "category" | "translation" | "position", targets = selection) {
    if (!targets.length || job) return;
    if (kind === "translation" && !(await askConfirm({
      message: `Tradurre ${targets.length} attività con l’AI? Le traduzioni esistenti verranno sostituite.`,
      confirmLabel: "Traduci",
    }))) return;
    cancel.current = false;
    setErrors([]);
    setProgress("Operazione in corso…");
    const ids = targets.map((item) => item.id);
    setKind(kind);

    start(async () => {
      try {
        if (kind === "category") {
          updateCategory({ ids, category: category.trim() });
          const outcome = await changeActivityCategoryAction(ids, category);
          setProgress(outcome.message ?? "");
          toast(outcome);
        } else if (kind === "position" && targets.length === 1) {
          const outcome = await resolveActivityPositionAction(targets[0].id);
          setProgress(outcome.message ?? "");
          toast(outcome);
        } else {
          const failures: string[] = [];
          let completed = 0;
          for (const item of targets) {
            if (cancel.current) break;
            setProgress(`${completed} / ${targets.length} · ${item.name}`);
            if (kind === "translation") {
              for (const lang of languages) {
                if (cancel.current) break;
                const result = await bulkTranslateActivityAction(item.id, lang);
                if (!result.ok) failures.push(`${item.name} (${lang.toUpperCase()}) · ${result.message}`);
              }
            } else {
              const result = await resolveActivityPositionAction(item.id);
              if (!result.ok) failures.push(`${item.name} · ${result.message}`);
            }
            if (!cancel.current || kind === "position") completed++;
          }
          setErrors(failures);
          if (!cancel.current) toast({ ok: failures.length === 0, message: failures.length
            ? `${failures.length} operazioni da verificare.` : "Operazione completata." });
          setProgress(`${cancel.current ? "Interrotto" : "Terminato"} · ${completed} / ${targets.length} attività elaborate`);
        }
      } catch {
        toast({ ok: false, message: "Operazione interrotta. Riprova." });
        setProgress("Operazione interrotta. Aggiorna l’elenco e riprova sulle righe rimaste.");
      } finally {
        router.refresh();
      }
    });
  }

  return (
    <>
      <div className="mb-3 space-y-3 rounded-xl bg-white p-3 ring-1 ring-lagoon-900/10">
        <div className="flex flex-wrap items-center gap-2">
          <strong className="mr-1 text-sm">{selection.length} selezionate</strong>
          <input disabled={job || !selection.length} className={`${inputClass} max-w-48`} aria-label="Nuova categoria"
            placeholder="Nuova categoria" list="bulk-categories" value={category} onChange={(event) => setCategory(event.target.value)} />
          <datalist id="bulk-categories">{categories.map((name) => <option key={name}>{name}</option>)}</datalist>
          <Button size="sm" disabled={job || !selection.length || !category.trim()} onClick={() => run("category")}>Cambia categoria</Button>
          <Button size="sm" disabled={job || !selection.length} onClick={() => run("translation")}>Traduci con l’AI</Button>
          <Button size="sm" disabled={job || !selection.length} onClick={() => run("position")}>Risolvi posizioni</Button>
          {job && kind !== "category" && <Button size="sm" variant="ghost" onClick={() => { cancel.current = true; }}>Interrompi</Button>}
        </div>
        {progress && <p role="status" className="text-sm">{progress}</p>}
        {errors.length > 0 && (
          <details className="text-sm text-amber-900">
            <summary>{errors.length} operazioni da verificare</summary>
            <ul className="mt-1 list-inside list-disc">{errors.map((error, index) => <li key={index}>{error}</li>)}</ul>
          </details>
        )}
      </div>
      <div className="flex items-center gap-2 rounded-t-xl bg-sand-50 p-3 text-xs font-medium text-lagoon-700">
        <label className="flex items-center gap-2">
          <input type="checkbox" disabled={job} checked={all}
            onChange={() => setSelected(all ? [] : items.map((item) => item.id))} />
          Seleziona tutte le attività della pagina
        </label>
      </div>
      <ul className="grid gap-3 md:gap-0 md:divide-y md:divide-lagoon-900/10 md:rounded-b-2xl md:bg-white">
        {visibleItems.map((item) => {
          const missing = languages.filter((lang) => !item.translations.includes(lang));
          const href = `/admin/activities/${item.id}`;
          const fixes = [
            [!item.image, "Foto", "immagini"],
            [!item.has_description, "Descrizione", "contenuti"],
            [!item.has_audio, "Audioguida", "contenuti"],
            [!item.has_coordinates, "Posizione", "info"],
            [missing.length > 0, `Traduzioni ${missing.join(", ").toUpperCase()}`, "traduzioni"],
            [!item.has_kind, "Tipo di luogo", "info"],
            [!item.has_hours, "Orari", "dettagli"],
          ] as const;
          return (
            <li key={item.id} className={`grid min-w-0 grid-cols-[auto_minmax(0,1fr)] items-start gap-x-3 gap-y-2 rounded-xl p-3 text-sm
              ring-1 ring-lagoon-900/5 md:grid-cols-[auto_minmax(0,1.3fr)_minmax(0,1fr)_minmax(6rem,auto)] md:rounded-none md:ring-0
              ${selected.includes(item.id) ? "bg-sand-50" : "bg-white"}`}>
              <input type="checkbox" aria-label={`Seleziona ${item.name}`} disabled={job} checked={selected.includes(item.id)} className="mt-1"
                onChange={(event) => {
                  const checked = event.target.checked;
                  setSelected((current) => checked ? [...current, item.id] : current.filter((id) => id !== item.id));
                }} />
              <div className="min-w-0 space-y-2">
                <Link href={href} prefetch={false} className="flex items-center gap-3 hover:underline">
                  {item.image && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={imageUrl(item.image, { w: 80, h: 80 })} alt="" loading="lazy" className="size-10 shrink-0 rounded-lg object-cover" />
                  )}
                  <span className="min-w-0 font-semibold [overflow-wrap:anywhere]">{item.name}
                    {item.address && <small className="block font-normal text-lagoon-700">{item.address}</small>}
                  </span>
                </Link>
                <div className="flex flex-wrap gap-1">
                  {item.category && <Badge>{item.category}</Badge>}
                  {!item.published && <Badge tone="warn">Bozza</Badge>}
                  {item.reservable && <Badge tone="good">Prenotazioni attive</Badge>}
                </div>
              </div>
              <div className="col-start-2 min-w-0 md:col-start-auto">
                <strong className="text-sm">Completezza {item.completeness}/7</strong>
                <div className="mt-1 flex flex-wrap items-center gap-1 text-xs">
                  {fixes.filter(([needed]) => needed).map(([, label, section]) =>
                    <Link key={label} href={`${href}#${section}`} prefetch={false} className="rounded-full bg-amber-50 px-2 py-1 text-amber-900 underline">{label}</Link>
                  )}
                  {!item.has_coordinates && item.can_resolve_position && (
                    <Button size="sm" variant="ghost" disabled={job} onClick={() => run("position", [item])}>Ricalcola posizione</Button>
                  )}
                </div>
              </div>
              <div className="col-start-2 flex flex-wrap gap-2 text-xs text-lagoon-700 md:col-start-auto md:flex-col md:items-end">
                {showSponsorship && <SponsorshipBadge {...item} />}
                <span>Aggiornata {formatDate(item.updated_at)}</span>
              </div>
            </li>
          );
        })}
      </ul>
    </>
  );
}
