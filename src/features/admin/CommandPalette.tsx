"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";

type Place = { id: number; name: string; category: string | null };
type Destination = { href: string; label: string; detail?: string };

export function CommandPalette({ pages, onShow }: { pages: Destination[]; onShow: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const results = useRef<HTMLUListElement>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [found, setFound] = useState<{ term: string; places: Place[]; error?: boolean } | null>(null);
  const term = query.trim();

  const show = useCallback(() => {
    const el = dialog.current;
    if (!el || el.open) return;
    onShow();
    setOpen(true);
    el.showModal();
    requestAnimationFrame(() => { if (el.open) input.current?.focus(); });
  }, [onShow]);

  useEffect(() => {
    const listener = (event: KeyboardEvent) => {
      if (event.key.toLowerCase() !== "k" || !(event.metaKey || event.ctrlKey)) return;
      event.preventDefault();
      if (dialog.current?.open) dialog.current.close();
      else show();
    };
    window.addEventListener("keydown", listener);
    return () => window.removeEventListener("keydown", listener);
  }, [show]);

  useEffect(() => {
    if (!open || !term) return;
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        const response = await fetch(`/api/admin/activities/search?q=${encodeURIComponent(term)}`, { signal: controller.signal });
        if (!response.ok) throw new Error("search");
        const data: { places: Place[] } = await response.json();
        if (!controller.signal.aborted) setFound({ term, places: data.places });
      } catch {
        if (!controller.signal.aborted) setFound({ term, places: [], error: true });
      }
    }, 180);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [open, term]);

  const links: Destination[] = [
    ...pages.filter((page) => page.label.toLocaleLowerCase("it").includes(term.toLocaleLowerCase("it"))),
    ...(found?.term === term ? found.places.map((place) => ({
      href: `/admin/activities/${place.id}`, label: place.name, detail: place.category ?? "Attività",
    })) : []),
  ];

  return (
    <>
      <button type="button" onClick={show} className="flex w-full items-center justify-between gap-2 rounded-xl border border-sand-50/20 px-3 py-2 text-left text-sm">
        Cerca <kbd className="text-xs text-sand-100/70">⌘K / Ctrl+K</kbd>
      </button>
      <dialog ref={dialog} onClose={() => { setOpen(false); setQuery(""); setFound(null); }}
        className="fixed inset-x-0 top-[12dvh] mx-auto w-[min(94vw,36rem)] overflow-hidden rounded-2xl bg-white text-lagoon-900 shadow-xl backdrop:bg-lagoon-950/60"
        aria-label="Cerca nel backoffice" onKeyDown={(event) => {
          const options = [...(results.current?.querySelectorAll<HTMLAnchorElement>("a") ?? [])];
          const index = options.indexOf(document.activeElement as HTMLAnchorElement);
          if (event.key === "ArrowDown" || event.key === "ArrowUp") {
            event.preventDefault();
            const next = event.key === "ArrowDown" ? options[index + 1] : options[index - 1];
            (next ?? input.current)?.focus();
          }
          if (event.key === "Enter" && event.target === input.current && options[0]) {
            event.preventDefault();
            options[0].click();
          }
        }}>
        <div className="flex items-center border-b border-sand-200">
          <input ref={input} aria-label="Cerca pagina o attività" placeholder="Cerca una pagina o un’attività…" maxLength={100}
            value={query} onChange={(event) => setQuery(event.target.value)} className="min-w-0 flex-1 p-4 outline-none" />
          <button type="button" onClick={() => dialog.current?.close()} className="mr-3 rounded px-2 py-1 text-sm">Chiudi</button>
        </div>
        <ul ref={results} className="max-h-[55dvh] overflow-auto p-2">
          {links.map((link) => <li key={link.href}>
            <Link prefetch={false} href={link.href} onClick={(event) => {
              if (!event.defaultPrevented) dialog.current?.close();
            }} className="flex justify-between gap-3 rounded-lg px-3 py-2 text-sm hover:bg-sand-100 focus:bg-sand-100">
              {link.label}{link.detail && <span className="text-xs text-lagoon-700">{link.detail}</span>}
            </Link>
          </li>)}
        </ul>
        {term && <p className="px-5 pb-3 text-sm text-lagoon-700" role="status">
          {found?.term !== term ? "Ricerca attività…" : found.error ? "Ricerca non disponibile." : links.length === 0 ? "Nessun risultato." : ""}
        </p>}
      </dialog>
    </>
  );
}
