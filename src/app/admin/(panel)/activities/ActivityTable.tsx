"use client";

import { imageUrl } from "@/lib/image-url";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useOptimistic, useRef, useState, useTransition } from "react";
import { Badge, Button, formatDate, inputClass } from "@/features/admin/ui";
import { SponsorshipBadge } from "@/features/admin/SponsorshipBadge";
import type { ActivityListItem } from "@/server/admin/activities";
import { bulkTranslateActivityAction, changeActivityCategoryAction, resolveActivityPositionAction } from "./actions";

const languages = ["en", "fr", "es", "de"] as const;

export function ActivityTable({ items, categories, showSponsorship }: {
  items: ActivityListItem[]; categories: string[]; showSponsorship: boolean;
}) {
  const router = useRouter();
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

  function run(kind: "category" | "translation" | "position") {
    if (!selection.length || job) return;
    if (kind === "translation" && !window.confirm(`Tradurre ${selection.length} attività con l’AI? Le traduzioni esistenti verranno sostituite.`)) return;
    cancel.current = false;
    setErrors([]);
    setProgress("Operazione in corso…");
    const ids = selection.map((item) => item.id);
    setKind(kind);

    start(async () => {
      try {
        if (kind === "category") {
          updateCategory({ ids, category: category.trim() });
          const outcome = await changeActivityCategoryAction(ids, category);
          setProgress(outcome.message ?? "");
        } else {
          const failures: string[] = [];
          let completed = 0;
          for (const item of selection) {
            if (cancel.current) break;
            setProgress(`${completed} / ${selection.length} · ${item.name}`);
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
          setProgress(`${cancel.current ? "Interrotto" : "Terminato"} · ${completed} / ${selection.length} attività elaborate`);
        }
      } catch {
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
      <div className="overflow-x-auto rounded-2xl bg-white ring-1 ring-lagoon-900/5">
        <table className="w-full text-left text-sm">
          <thead className="bg-sand-50 text-xs font-medium text-lagoon-700">
            <tr>
              <th className="p-3"><input type="checkbox" aria-label="Seleziona tutte le attività della pagina" disabled={job} checked={all}
                onChange={() => { setSelected(all ? [] : items.map((item) => item.id)); }} /></th>
              <th className="p-3">Nome</th>
              <th className="p-3">Categoria</th>
              <th className="p-3">Stato scheda</th>
              {showSponsorship && <th className="p-3">Sponsorizzazione</th>}
              <th className="p-3">Aggiornata</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-lagoon-900/5">
            {visibleItems.map((item) => {
              const missing = languages.filter((lang) => !item.translations.includes(lang));
              return (
                <tr key={item.id} className={selected.includes(item.id) ? "bg-sand-50" : "hover:bg-sand-50"}>
                  <td className="p-3"><input type="checkbox" aria-label={`Seleziona ${item.name}`} disabled={job} checked={selected.includes(item.id)}
                    onChange={(event) => {
                                    setSelected(event.target.checked ? [...selected, item.id] : selected.filter((id) => id !== item.id));
                    }} /></td>
                  <td className="min-w-48 p-3">
                    <Link href={`/admin/activities/${item.id}`} prefetch={false} className="flex items-center gap-3 hover:underline">
                      {item.image ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={imageUrl(item.image, { w: 80, h: 80 })} alt="" loading="lazy" className="size-10 shrink-0 rounded-lg object-cover" />
                      ) : <span className="size-10 shrink-0 rounded-lg bg-sand-200" />}
                      <span className="font-medium">{item.name}{item.address && <small className="block font-normal text-lagoon-700">{item.address}</small>}</span>
                    </Link>
                  </td>
                  <td className="p-3">{item.category ?? "—"}</td>
                  <td className="p-3"><div className="flex min-w-32 flex-wrap gap-1">
                    {!item.has_coordinates && <Badge tone="warn">non in mappa</Badge>}
                    {!item.image && <Badge tone="warn">senza foto</Badge>}
                    {!item.has_description && <Badge tone="warn">senza descrizione</Badge>}
                    {!item.has_audio && <Badge tone="warn">senza testo audioguida</Badge>}
                    {missing.length ? <Badge tone="warn">manca {missing.join(", ")}</Badge> : <Badge tone="good">tradotta</Badge>}
                  </div></td>
                  {showSponsorship && <td className="p-3"><SponsorshipBadge {...item} /></td>}
                  <td className="p-3">{formatDate(item.updated_at)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </>
  );
}
