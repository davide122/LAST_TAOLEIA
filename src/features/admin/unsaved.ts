"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { askConfirm } from "./confirm";

/**
 * Warns before leaving a page with unsaved changes, with our own dialog.
 * Links, back/forward and explicit actions (logout, "Duplica") ask first.
 * Closing the tab or reloading still relies on the browser's own leave-page
 * guard: browsers allow no custom dialog there.
 */

let dirtyForms = 0;
// After the visitor chose to leave, the next navigations go through without asking again.
let leavingUntil = 0;

const leaving = () => Date.now() < leavingUntil;

/** Resolves true when there is nothing to lose or the user chose to leave anyway. */
export async function confirmAdminNavigation(): Promise<boolean> {
  if (dirtyForms === 0 || leaving()) return true;
  const ok = await askConfirm({
    title: "Modifiche non salvate",
    message: "Ci sono modifiche da salvare. Se esci adesso andranno perse.",
    confirmLabel: "Esci senza salvare",
    cancelLabel: "Resta qui",
    danger: true,
  });
  if (ok) leavingUntil = Date.now() + 5_000;
  return ok;
}

export function useUnsavedChanges(dirty: boolean) {
  const router = useRouter();
  useEffect(() => {
    if (!dirty) return;
    dirtyForms++;
    const url = window.location.href;
    const state = window.history.state;

    const beforeUnload = (event: BeforeUnloadEvent) => {
      if (leaving()) return;
      event.preventDefault();
      event.returnValue = "";
    };
    const click = (event: MouseEvent) => {
      if (leaving() || event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const link = (event.target as Element | null)?.closest<HTMLAnchorElement>("a[href]");
      if (!link || link.target || link.hasAttribute("download")) return;
      const destination = new URL(link.href);
      if (destination.origin !== location.origin) return; // the browser's leave-page guard covers it
      if (destination.pathname === location.pathname && destination.search === location.search) return;
      event.preventDefault();
      event.stopPropagation();
      void confirmAdminNavigation().then((ok) => {
        if (ok) router.push(destination.pathname + destination.search + destination.hash);
      });
    };
    const pop = (event: PopStateEvent) => {
      if (leaving()) return;
      const current = new URL(window.location.href);
      const original = new URL(url);
      if (current.pathname === original.pathname && current.search === original.search) return;
      // Stay on the page while we ask; go only if the user confirms.
      event.stopImmediatePropagation();
      window.history.pushState(state, "", url);
      void confirmAdminNavigation().then((ok) => {
        if (ok) router.push(current.pathname + current.search + current.hash);
      });
    };
    window.addEventListener("beforeunload", beforeUnload);
    document.addEventListener("click", click, true);
    window.addEventListener("popstate", pop, true);
    return () => {
      dirtyForms--;
      window.removeEventListener("beforeunload", beforeUnload);
      document.removeEventListener("click", click, true);
      window.removeEventListener("popstate", pop, true);
    };
  }, [dirty, router]);
}
