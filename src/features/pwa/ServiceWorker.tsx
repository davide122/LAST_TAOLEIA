"use client";

import { useEffect, useSyncExternalStore } from "react";

// Bump to wipe every visitor's browser again (e.g. after a breaking change).
const RESET_ID = "2026-12-remaster";
const RESET_KEY = "taoleia.reset";

// Everything the previous app stored in the browser.
const OLD_STORAGE_KEYS = [
  "activitiesCache", "activitiesCacheTimestamp", "bot_email_verified", "categoriesCache", "categoriesCacheTimestamp",
  "chatTutorialCompleted", "lastMapVisit", "preferredLanguage", "pwaInstallPromptDismissed", "selectedLanguage",
  "sessionId", "taoleia-audio-enabled", "taoleia-contrast", "taoleia-font-size", "tipsShown", "welcomeGuideSeen",
];
const OLD_DATABASES = ["TaoleiaOfflineDB"];

/**
 * One-time clean start for phones that used the previous Taoleia: removes its
 * service worker, caches, stored values and offline database, so everyone
 * starts from zero on the new app. Runs once per RESET_ID, then never again.
 * (The old worker also self-destructs: see public/service-worker.js.)
 */
async function cleanStartOnce(): Promise<void> {
  if (localStorage.getItem(RESET_KEY) === RESET_ID) return;
  try {
    if ("serviceWorker" in navigator) {
      const regs = await navigator.serviceWorker.getRegistrations();
      await Promise.all(regs.filter((r) => !r.active?.scriptURL.endsWith("/sw.js")).map((r) => r.unregister()));
    }
    if ("caches" in window) {
      const keys = await caches.keys();
      await Promise.all(keys.filter((k) => !/^taoleia-v\d+-/.test(k)).map((k) => caches.delete(k)));
    }
    for (const key of OLD_STORAGE_KEYS) {
      localStorage.removeItem(key);
      sessionStorage.removeItem(key);
    }
    for (const name of OLD_DATABASES) indexedDB.deleteDatabase(name);
  } catch (err) {
    console.warn("[reset] clean start incomplete", err);
  }
  localStorage.setItem(RESET_KEY, RESET_ID);
}

/** Clean start for returning phones, then the service worker (production only: it would cache dev bundles). */
export function ServiceWorker() {
  useEffect(() => {
    void cleanStartOnce().then(() => {
      if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
      navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" }).catch((err) => {
        console.warn("[sw] registration failed", err);
      });
    });
  }, []);
  return null;
}

function subscribe(cb: () => void) {
  window.addEventListener("online", cb);
  window.addEventListener("offline", cb);
  return () => {
    window.removeEventListener("online", cb);
    window.removeEventListener("offline", cb);
  };
}

export function useOnline(): boolean {
  return useSyncExternalStore(subscribe, () => navigator.onLine, () => true);
}
