import Link from "next/link";
import { ActivityListFilters, countActivityStatus, listActivities, listCategories } from "@/server/admin/activities";
import { requireAdminPage } from "@/server/auth/guard";
import { ButtonLink, EmptyState, inputClass, Notice, PageHeader } from "@/features/admin/ui";
import { previewPlaceKinds } from "@/server/admin/classification";
import { KindProposals } from "./KindProposals";
import { ActivityTable } from "./ActivityTable";

export default async function ActivitiesPage({ searchParams }: PageProps<"/admin/activities">) {
  const { role } = await requireAdminPage();
  const sp = await searchParams;
  const filters = ActivityListFilters.parse(sp);
  const showSponsorship = role === "admin";
  if (!showSponsorship) {
    filters.sponsorship = undefined;
    if (filters.sort === "sponsorship") filters.sort = "name";
  }
  const [{ items, total, pageSize }, categories, proposal, status] = await Promise.all([
    listActivities(filters, showSponsorship), listCategories(),
    role === "admin" && sp.proponi === "1" ? previewPlaceKinds() : null, countActivityStatus(),
  ]);
  const { q, category, sponsorship, sort, page, completeness, publication, classification } = filters;
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const href = (target: number) => `/admin/activities?${new URLSearchParams({ q, category, sponsorship: sponsorship ?? "", sort, completeness: completeness ?? "", publication: publication ?? "", classification: classification ?? "", page: String(target) })}`;

  return (
    <>
      <PageHeader title="Attività" subtitle={`${total.toLocaleString("it-IT")} attività`}
        actions={<>
          <ButtonLink href="/admin/activities?classification=unclassified" variant="ghost"
            aria-current={classification ? "page" : undefined}>Da classificare</ButtonLink>
          {role === "admin" && <ButtonLink href="/admin/activities?proponi=1#proposte-tipologie" variant="ghost">Classifica tipologie</ButtonLink>}
          <ButtonLink href="/admin/activities/new" variant="accent">Nuova attività</ButtonLink>
        </>} />
      {sp.deleted && <div className="mb-4"><Notice tone="success">Attività eliminata.</Notice></div>}
      {typeof sp.classificate === "string" && /^\d+$/.test(sp.classificate) &&
        <div className="mb-4"><Notice tone="success">{sp.classificate === "1" ? "Una attività classificata." : `${sp.classificate} attività classificate.`}</Notice></div>}
      {proposal && <KindProposals {...proposal} />}
      <nav aria-label="Stato delle schede" className="mb-4 flex flex-wrap gap-2">
        {([
          ["Tutte", "/admin/activities", !publication && !completeness, status.drafts + status.published],
          ["Da verificare (bozze)", "/admin/activities?publication=draft", publication === "draft" && !completeness, status.drafts],
          ["Pubblicate", "/admin/activities?publication=published", publication === "published" && !completeness, status.published],
          ["Pubblicate da completare", "/admin/activities?publication=published&completeness=incomplete", publication === "published" && completeness === "incomplete", null],
        ] as const).map(([label, link, active, count]) => (
          <Link key={link} href={link} aria-current={active ? "page" : undefined}
            className={`rounded-full px-4 py-1.5 text-sm ring-1 ring-lagoon-900/15 ${active ? "bg-lagoon-900 text-sand-50" : "bg-white hover:bg-sand-50"}`}>
            {label}{count !== null && <span className="ml-1 tabular-nums opacity-70">{count}</span>}
          </Link>
        ))}
      </nav>
      {publication === "draft" && <div className="mb-4"><Notice tone="info">Le bozze non sono visibili ai visitatori e Taoleia non le usa. Apri ogni scheda, controlla che i dati siano veri e premi “Pubblica”.</Notice></div>}
      <form className="mb-5 flex flex-wrap items-end gap-2" role="search">
        <label className="grid gap-1 text-sm">Cerca
          <input name="q" defaultValue={q} maxLength={200} placeholder="Nome o indirizzo" className={inputClass} />
        </label>
        <label className="grid gap-1 text-sm">Categoria
          <select name="category" defaultValue={category} className={inputClass}>
            <option value="">Tutte le categorie</option>
            {categories.map((name) => <option key={name}>{name}</option>)}
          </select>
        </label>
        {showSponsorship && <label className="grid gap-1 text-sm">Sponsorizzazione
          <select name="sponsorship" defaultValue={sponsorship ?? ""} className={inputClass}>
            <option value="">Tutte</option>
            <option value="active">Attive</option>
            <option value="expiring">In scadenza entro 30 giorni</option>
            <option value="expired">Scadute</option>
          </select>
        </label>}
        <label className="grid gap-1 text-sm">Completezza
          <select name="completeness" defaultValue={completeness ?? ""} className={inputClass}>
            <option value="">Tutte</option>
            <option value="incomplete">Da completare</option>
          </select>
        </label>
        <label className="grid gap-1 text-sm">Classificazione
          <select name="classification" defaultValue={classification ?? ""} className={inputClass}>
            <option value="">Tutte</option>
            <option value="unclassified">Da classificare</option>
          </select>
        </label>
        <label className="grid gap-1 text-sm">Pubblicazione
          <select name="publication" defaultValue={publication ?? ""} className={inputClass}>
            <option value="">Tutte</option>
            <option value="draft">Solo bozze</option>
            <option value="published">Solo pubblicate</option>
          </select>
        </label>
        <label className="grid gap-1 text-sm">Ordina per
          <select name="sort" defaultValue={sort} className={inputClass}>
            <option value="name">Nome</option><option value="category">Categoria</option>
            <option value="updated">Ultimo aggiornamento</option>
            {showSponsorship && <option value="sponsorship">Sponsorizzazione</option>}
          </select>
        </label>
        <button className="h-10 rounded-xl bg-lagoon-900 px-4 text-sm text-white">Applica</button>
        <Link href="/admin/activities" className="self-center text-sm underline">Azzera</Link>
      </form>
      {items.length > 0 ? <ActivityTable key={href(page)} items={items} categories={categories} showSponsorship={showSponsorship} /> : (
        <EmptyState title="Nessuna attività trovata">{total > 0 && <Link href={href(pages)} className="underline">Vai all’ultima pagina</Link>}</EmptyState>
      )}
      {total > 0 && page <= pages && (
        <nav aria-label="Pagine attività" className="mt-4 flex flex-wrap items-center justify-between gap-2 text-sm">
          <span>{(page - 1) * pageSize + 1}–{Math.min(page * pageSize, total)} di {total} · Pagina {page} di {pages}</span>
          <div className="flex gap-4">
            {page > 1 && <Link className="underline" href={href(page - 1)}>← Precedente</Link>}
            {page < pages && <Link className="underline" href={href(page + 1)}>Successiva →</Link>}
          </div>
        </nav>
      )}
    </>
  );
}
