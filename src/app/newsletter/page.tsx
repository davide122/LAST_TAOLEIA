import type { Metadata } from "next";
import Link from "next/link";
import { NEWSLETTER, toLang } from "@/lib/i18n";
import { NewsletterForm, ConfirmButton } from "./NewsletterClient";

export const metadata: Metadata = {
  title: "Newsletter · Taoleia",
  robots: { index: true, follow: true },
};

export default async function NewsletterPage({ searchParams }: PageProps<"/newsletter">) {
  const sp = await searchParams;
  const lang = toLang(sp.lang);
  const token = typeof sp.token === "string" ? sp.token : null;
  const t = NEWSLETTER[lang];

  return (
    <main className="relative grid min-h-dvh place-items-center p-6">
      <div aria-hidden className="absolute inset-0 -z-10">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/sfondo-blur.webp" alt="" className="size-full object-cover" />
        <div className="absolute inset-0 bg-lagoon-950/80" />
      </div>
      <div lang={lang} className="w-full max-w-md rounded-3xl bg-sand-50 p-8 text-lagoon-900 shadow-2xl">
        <p className="font-display text-2xl">Taoleia</p>
        {token ? (
          <>
            <h1 className="mt-4 font-display text-3xl leading-tight">{t.confirmTitle}</h1>
            <div className="mt-6">
              <ConfirmButton token={token} lang={lang} />
            </div>
          </>
        ) : (
          <>
            <h1 className="mt-4 font-display text-3xl leading-tight">{t.title}</h1>
            <p className="mt-3 text-lagoon-800">{t.intro}</p>
            <div className="mt-6">
              <NewsletterForm lang={lang} />
            </div>
            <p className="mt-4 text-xs text-lagoon-700/70">
              {t.privacy}{" "}
              <a href="/privacy" className="underline">Privacy</a>
            </p>
          </>
        )}
        <Link href="/" className="mt-6 inline-block text-sm font-medium text-terracotta-600 hover:underline">
          ← {t.back}
        </Link>
      </div>
    </main>
  );
}
