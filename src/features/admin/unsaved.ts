"use client";

import { useEffect } from "react";

const warning = "Ci sono modifiche da salvare. Vuoi uscire e perderle?";
const prompted = new WeakSet<Event>();
const eventName = "taoleia:admin-navigate";

export function confirmAdminNavigation() {
  return window.dispatchEvent(new Event(eventName, { cancelable: true }));
}

export function useUnsavedChanges(dirty: boolean) {
  useEffect(() => {
    if (!dirty) return;
    const url = window.location.href;
    const state = window.history.state;
    const confirmNavigation = (event: Event) => {
      if (event.defaultPrevented || prompted.has(event)) return;
      prompted.add(event);
      if (!window.confirm(warning)) event.preventDefault();
    };
    const beforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    const click = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const link = (event.target as Element | null)?.closest<HTMLAnchorElement>("a[href]");
      if (!link || link.target || link.hasAttribute("download")) return;
      const destination = new URL(link.href);
      if (destination.origin !== location.origin) return; // handled by beforeunload
      if (destination.pathname === location.pathname && destination.search === location.search) return;
      confirmNavigation(event);
    };
    const pop = (event: PopStateEvent) => {
      const current = new URL(window.location.href);
      const original = new URL(url);
      if (current.pathname === original.pathname && current.search === original.search) return;
      if (prompted.has(event)) return;
      prompted.add(event);
      if (!window.confirm(warning)) {
        event.stopImmediatePropagation();
        window.history.pushState(state, "", url);
      }
    };
    window.addEventListener("beforeunload", beforeUnload);
    document.addEventListener("click", click, true);
    window.addEventListener("popstate", pop, true);
    window.addEventListener(eventName, confirmNavigation);
    return () => {
      window.removeEventListener("beforeunload", beforeUnload);
      document.removeEventListener("click", click, true);
      window.removeEventListener("popstate", pop, true);
      window.removeEventListener(eventName, confirmNavigation);
    };
  }, [dirty]);
}
