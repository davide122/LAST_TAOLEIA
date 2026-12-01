"use client";

import { LANGUAGES, LANGUAGE_NAMES, STRINGS, type Lang } from "@/lib/i18n";

const FLAGS: Record<Lang, string> = { it: "🇮🇹", en: "🇬🇧", fr: "🇫🇷", es: "🇪🇸", de: "🇩🇪" };

/** First-visit language choice, shown full screen over the blurred background. */
export function LanguageGate({ onPick }: { onPick: (lang: Lang) => void }) {
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-lagoon-950/70 p-6 backdrop-blur-md">
      <div className="w-full max-w-sm text-center">
        <p className="font-display text-4xl text-sand-50">Taoleia</p>
        <p className="mt-2 text-sm text-sand-100/70">
          {LANGUAGES.map((l) => STRINGS[l].chooseLanguage).slice(0, 2).join(" · ")}
        </p>
        <ul className="mt-8 grid gap-3">
          {LANGUAGES.map((lang) => (
            <li key={lang}>
              <button
                type="button"
                onClick={() => onPick(lang)}
                lang={lang}
                className="flex w-full items-center gap-4 rounded-2xl bg-sand-50/10 px-5 py-4 text-left text-lg text-sand-50 ring-1 ring-sand-50/10 transition hover:bg-sand-50/20"
              >
                <span className="text-2xl" aria-hidden>
                  {FLAGS[lang]}
                </span>
                {LANGUAGE_NAMES[lang]}
              </button>
            </li>
          ))}
        </ul>
        <p className="mt-8 text-xs text-sand-100/50">
          <a href="/privacy" className="hover:text-sand-50 hover:underline">Privacy</a>
          {" · "}
          <a href="/cookie" className="hover:text-sand-50 hover:underline">Cookie</a>
          {" · "}
          <a href="/come-funziona" className="hover:text-sand-50 hover:underline">Come sceglie Taoleia</a>
          {" · "}
          <a href="/per-le-attivita" className="hover:text-sand-50 hover:underline">Per le attività</a>
          {" · "}
          <a href="/partner" className="hover:text-sand-50 hover:underline">Area partner</a>
        </p>
      </div>
    </div>
  );
}

export function LanguageSelect({ lang, onChange }: { lang: Lang; onChange: (lang: Lang) => void }) {
  return (
    <label className="relative">
      <span className="sr-only">{STRINGS[lang].chooseLanguage}</span>
      <select
        value={lang}
        onChange={(e) => onChange(e.target.value as Lang)}
        className="h-10 appearance-none rounded-full bg-sand-50/10 pl-3 pr-8 text-sm text-sand-50 ring-1 ring-sand-50/15 focus:outline-none"
      >
        {LANGUAGES.map((l) => (
          <option key={l} value={l} className="text-lagoon-900">
            {FLAGS[l]} {l.toUpperCase()}
          </option>
        ))}
      </select>
      <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-sand-50/70">▾</span>
    </label>
  );
}
