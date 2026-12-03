import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { unsubscribeOutreach } from "@/server/outreach/contacts";

export const metadata: Metadata = {
  title: "Disiscrizione · Taoleia",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

async function confirmUnsubscribe(token: string) {
  "use server";
  await unsubscribeOutreach(token);
  redirect(`/disiscrizione/${encodeURIComponent(token)}?fatto=1`);
}

export default async function UnsubscribePage({ params, searchParams }: PageProps<"/disiscrizione/[token]">) {
  const [{ token }, search] = await Promise.all([params, searchParams]);
  const done = search.fatto === "1";
  return (
    <main className="grid min-h-dvh place-items-center bg-sand-50 p-6 text-lagoon-900">
      <div className="w-full max-w-md space-y-4 rounded-3xl bg-white p-8 ring-1 ring-lagoon-900/10">
        <p className="font-display text-xl">Taoleia</p>
        <h1 className="font-display text-3xl">{done ? "Fatto, non ti scriverò più." : "Disiscrizione"}</h1>
        {done ? <p>Buona stagione!</p> : (
          <form action={confirmUnsubscribe.bind(null, token)} className="space-y-4">
            <p>Puoi scegliere di non ricevere più email di presentazione da Taoleia.</p>
            <button type="submit" className="rounded-xl bg-lagoon-900 px-4 py-2 font-medium text-sand-50">Disiscrivimi</button>
          </form>
        )}
      </div>
    </main>
  );
}
