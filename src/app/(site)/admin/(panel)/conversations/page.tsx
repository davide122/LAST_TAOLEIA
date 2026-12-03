import { requireAdminPage } from "@/server/auth/guard";
import Link from "next/link";
import { LANGUAGES } from "@/lib/i18n";
import { listConversations } from "@/server/admin/insights";
import { EmptyState, formatDate, inputClass, PageHeader } from "@/features/admin/ui";

export default async function ConversationsPage({ searchParams }: PageProps<"/admin/conversations">) {
  await requireAdminPage();
  const sp = await searchParams;
  const page = Math.max(1, Number(sp.page) || 1);
  const lang = typeof sp.lang === "string" && (LANGUAGES as readonly string[]).includes(sp.lang) ? sp.lang : undefined;
  const q = typeof sp.q === "string" ? sp.q : "";
  const { rows, total, pageSize } = await listConversations({ page, lang, q });
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const link = (p: number) => `?${new URLSearchParams({ ...(lang ? { lang } : {}), ...(q ? { q } : {}), page: String(p) })}`;

  return (
    <>
      <PageHeader title="Conversazioni" subtitle={`${total.toLocaleString("it-IT")} conversazioni registrate`} />
      <form className="mb-5 flex flex-wrap gap-2" role="search">
        <input name="q" defaultValue={q} placeholder="Cerca nel testo dei messaggi" className={`${inputClass} max-w-sm`} />
        <select name="lang" defaultValue={lang ?? ""} className={`${inputClass} max-w-[10rem]`}>
          <option value="">Tutte le lingue</option>
          {LANGUAGES.map((l) => (
            <option key={l} value={l}>{l.toUpperCase()}</option>
          ))}
        </select>
        <button className="h-10 rounded-xl bg-lagoon-900 px-4 text-sm font-medium text-sand-50">Filtra</button>
      </form>

      {rows.length === 0 ? (
        <EmptyState title="Nessuna conversazione" />
      ) : (
        <div className="overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-lagoon-900/5">
          <ul className="divide-y divide-lagoon-900/5">
            {rows.map((c) => (
              <li key={c.id}>
                <Link href={`/admin/conversations/${c.id}`} className="flex items-center gap-4 px-4 py-3 hover:bg-sand-50">
                  <span className="w-8 shrink-0 rounded bg-lagoon-900/5 py-0.5 text-center text-xs font-medium">{c.language.toUpperCase()}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate">{c.first_question ?? <em className="text-lagoon-700/50">nessuna domanda</em>}</span>
                    <span className="text-xs text-lagoon-700/60">
                      {formatDate(c.start_time)} · {c.messages} messaggi{c.cards ? ` · ${c.cards} schede` : ""}
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}

      {pages > 1 && (
        <nav className="mt-4 flex items-center justify-center gap-3 text-sm" aria-label="Pagine">
          {page > 1 && <Link href={link(page - 1)} className="hover:underline">← Precedenti</Link>}
          <span className="text-lagoon-700/70">Pagina {page} di {pages}</span>
          {page < pages && <Link href={link(page + 1)} className="hover:underline">Successive →</Link>}
        </nav>
      )}
    </>
  );
}
