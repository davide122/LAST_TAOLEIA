import { headers } from "next/headers";
import { PUBLIC_PAGE } from "@/lib/i18n";
import { appPath, PUBLIC_LANG_HEADER, publicLanguage } from "@/lib/public-links";
import { publicPrimaryAction } from "@/features/sharing/PublicPage";

export default async function NotFound() {
  const lang = publicLanguage((await headers()).get(PUBLIC_LANG_HEADER));
  return (
    <main className="grid min-h-dvh place-items-center bg-sand-50 px-5 text-center text-lagoon-900">
      <div className="space-y-5">
        <p className="font-display text-2xl">Taoleia</p>
        <h1 className="font-display text-4xl">{PUBLIC_PAGE[lang].notFound}</h1>
        <a className={publicPrimaryAction} href={appPath(lang)}>{PUBLIC_PAGE[lang].openApp}</a>
      </div>
    </main>
  );
}
