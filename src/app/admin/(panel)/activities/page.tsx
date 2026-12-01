import Link from "next/link";
import { listActivities, listCategories } from "@/server/admin/activities";
import { SponsorshipFilter } from "@/server/admin/sponsorship";
import { requireAdminPage } from "@/server/auth/guard";
import { BackfillButton } from "./BackfillButton";
import { SponsorshipBadge } from "@/features/admin/SponsorshipBadge";
import { Badge, ButtonLink, EmptyState, formatDate, inputClass, Notice, PageHeader } from "@/features/admin/ui";

export default async function ActivitiesPage({ searchParams }: PageProps<"/admin/activities">) {
  await requireAdminPage();
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q : "";
  const category = typeof sp.category === "string" ? sp.category : "";
  const sponsorship = SponsorshipFilter.safeParse(sp.sponsorship).data;
  const [activities, categories] = await Promise.all([listActivities({ q, category, sponsorship }), listCategories()]);
  const filtered = q || category || sponsorship;
  const missingOnMap = activities.filter((a) => !a.has_coordinates).length;

  return (
    <>
      <PageHeader
        title="Attività"
        subtitle={`${activities.length} attività${filtered ? " trovate" : " in guida"}`}
        actions={<ButtonLink href="/admin/activities/new" variant="accent">Nuova attività</ButtonLink>}
      />
      {sp.deleted && <div className="mb-4"><Notice tone="success">Attività eliminata.</Notice></div>}
      {missingOnMap > 0 && !filtered && (
        <div className="mb-5 rounded-2xl bg-amber-50 p-4 ring-1 ring-amber-200">
          <p className="mb-3 text-sm text-amber-900">
            {missingOnMap} attività non compaiono sulla mappa: i link brevi di Google Maps non contengono le coordinate.
            Il pulsante le recupera seguendo i link. Le attività senza link vanno completate a mano.
          </p>
          <BackfillButton missing={missingOnMap} />
        </div>
      )}

      <form className="mb-5 flex flex-wrap gap-2" role="search">
        <input name="q" defaultValue={q} placeholder="Cerca per nome o indirizzo" className={`${inputClass} max-w-sm`} />
        <select name="category" defaultValue={category} className={`${inputClass} max-w-xs`}>
          <option value="">Tutte le categorie</option>
          {categories.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
        <select name="sponsorship" aria-label="Sponsorizzazione" defaultValue={sponsorship ?? ""} className={`${inputClass} max-w-xs`}>
          <option value="">Qualsiasi sponsorizzazione</option>
          <option value="active">Solo sponsorizzate</option>
          <option value="expiring">In scadenza entro 30 giorni</option>
          <option value="expired">Scadute</option>
        </select>
        <button className="h-10 rounded-xl bg-lagoon-900 px-4 text-sm font-medium text-sand-50">Filtra</button>
        {filtered && (
          <Link href="/admin/activities" className="self-center text-sm text-lagoon-700 hover:underline">
            Azzera
          </Link>
        )}
      </form>

      {activities.length === 0 ? (
        <EmptyState title="Nessuna attività trovata">Prova a cambiare i filtri o crea una nuova attività.</EmptyState>
      ) : (
        <div className="overflow-x-auto rounded-2xl bg-white shadow-sm ring-1 ring-lagoon-900/5">
          <table className="w-full text-sm">
            <thead className="bg-sand-50 text-left text-xs uppercase tracking-wider text-lagoon-700/70">
              <tr>
                <th className="px-4 py-3">Nome</th>
                <th className="hidden px-4 py-3 md:table-cell">Categoria</th>
                <th className="hidden px-4 py-3 lg:table-cell">Stato</th>
                <th className="px-4 py-3"><span className="sm:hidden">Sponsor</span><span className="hidden sm:inline">Sponsorizzazione</span></th>
                <th className="hidden px-4 py-3 sm:table-cell">Aggiornata</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-lagoon-900/5">
              {activities.map((a) => {
                const missing = ["en", "fr", "es", "de"].filter((l) => !a.translations.includes(l));
                return (
                  <tr key={a.id} className="hover:bg-sand-50">
                    <td className="px-4 py-3">
                      <Link href={`/admin/activities/${a.id}`} className="flex items-center gap-3">
                        {a.image ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={a.image} alt="" className="size-10 shrink-0 rounded-lg object-cover" />
                        ) : (
                          <span className="size-10 shrink-0 rounded-lg bg-sand-200" />
                        )}
                        <span>
                          <span className="block font-medium hover:underline">{a.name}</span>
                          {a.address && <span className="block truncate text-xs text-lagoon-700/60">{a.address}</span>}
                        </span>
                      </Link>
                    </td>
                    <td className="hidden px-4 py-3 md:table-cell">{a.category ?? "—"}</td>
                    <td className="hidden space-x-1 px-4 py-3 lg:table-cell">
                      {!a.has_coordinates && <Badge tone="warn">non in mappa</Badge>}
                      {!a.image && <Badge tone="warn">senza foto</Badge>}
                      {missing.length > 0 ? <Badge tone="warn">manca {missing.join(", ")}</Badge> : <Badge tone="good">tradotta</Badge>}
                    </td>
                    <td className="px-4 py-3"><SponsorshipBadge active_until={a.active_until} expired_on={a.expired_on} /></td>
                    <td className="hidden px-4 py-3 text-lagoon-700/70 sm:table-cell">{formatDate(a.updated_at)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
