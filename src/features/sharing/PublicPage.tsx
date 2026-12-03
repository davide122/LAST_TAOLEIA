import type { ReactNode } from "react";
import { LANGUAGE_NAMES, LANGUAGES, PUBLIC_PAGE, type Lang } from "@/lib/i18n";
import { appPath, publicPath, type PublicKind } from "@/lib/public-links";

export const publicPrimaryAction = "inline-flex min-h-12 items-center justify-center rounded-full bg-lagoon-900 px-5 py-2.5 text-center text-sm font-semibold text-sand-50 hover:bg-lagoon-800";
export const publicSecondaryAction = "inline-flex min-h-11 items-center justify-center rounded-full px-4 py-2.5 text-center text-sm font-semibold text-lagoon-900 ring-1 ring-lagoon-700/40 hover:bg-sand-100";
export const publicTextLink = "font-semibold text-terracotta-700 underline decoration-terracotta-700/55 underline-offset-4 hover:decoration-current";

export function PublicPage({ lang, kind, slug, children }: { lang: Lang; kind: PublicKind; slug: string; children: ReactNode }) {
  const copy = PUBLIC_PAGE[lang];
  return (
    <div className="min-h-dvh bg-sand-50 text-lagoon-900">
      <a href="#content" className="sr-only z-10 rounded-lg bg-sand-50 p-3 focus:not-sr-only focus:absolute focus:top-2 focus:left-2">{copy.skip}</a>
      <header className="bg-lagoon-950 text-sand-50">
        <div className="mx-auto flex max-w-4xl items-center justify-between gap-2 px-4 py-2 sm:px-7">
          <a href={appPath(lang)} className="flex min-h-11 items-center font-display text-2xl">Taoleia<span className="text-terracotta-300" aria-hidden="true">.</span></a>
          <nav className="flex gap-0.5 sm:gap-1">
            {LANGUAGES.map((language) => <a key={language} href={publicPath(kind, slug, language)} lang={language}
              hrefLang={language} aria-label={LANGUAGE_NAMES[language]} aria-current={lang === language ? "page" : undefined}
              className="grid min-h-11 min-w-9 place-items-center rounded-full px-1 text-[13px] font-semibold uppercase text-sand-100 hover:bg-lagoon-800 aria-[current=page]:bg-sand-50 aria-[current=page]:text-lagoon-900 sm:min-w-11">{language}</a>)}
          </nav>
        </div>
      </header>
      <main id="content" tabIndex={-1} className="mx-auto max-w-4xl px-4 py-6 sm:px-7 sm:py-10">
        {children}
      </main>
      <footer className="mx-auto max-w-4xl px-4 pb-8 sm:px-7">
        <p className="border-t border-sand-200 pt-5 text-sm text-lagoon-700">Taoleia · That&apos;s Taormina</p>
      </footer>
    </div>
  );
}

export function PublicActions({ lang, action, question, children }: {
  lang: Lang; action: string; question: string; children?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-center gap-3">
      <a className={publicPrimaryAction} href={appPath(lang, { q: question })}>{action} <span aria-hidden="true" className="ml-2">↗</span></a>
      {children}
      <a className={publicSecondaryAction} href={appPath(lang)}>{PUBLIC_PAGE[lang].openApp}</a>
    </div>
  );
}
