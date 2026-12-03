import Link from "next/link";
import { buttonClass, Field, formatDate, inputClass, Notice, PageHeader, Panel } from "@/features/admin/ui";
import { requireAdminPage } from "@/server/auth/guard";
import {
  dailyOutreachUsage, listContacts, listSuppressions, OutreachFilter, outreachCategories, outreachCounts, outreachSettings,
} from "@/server/outreach/contacts";
import { senderConfigured } from "@/server/outreach/send";
import { OutreachSettingsForm } from "./OutreachForms";
import { OutreachQueue } from "./OutreachQueue";
import { statusLabel } from "./status";

export const maxDuration = 90;

const suppressionLabel = { unsubscribe: "Disiscrizione", bounce: "Email rifiutata", manual: "Esclusione manuale" };

export default async function OutreachPage({ searchParams }: PageProps<"/admin/outreach">) {
  await requireAdminPage("admin");
  const filter = OutreachFilter.parse(await searchParams);
  const [contacts, categories, counts, settings, usage, suppressions] = await Promise.all([
    listContacts(filter), outreachCategories(), outreachCounts(), outreachSettings(), dailyOutreachUsage(), listSuppressions(),
  ]);
  const senderReady = senderConfigured();
  const allParams = new URLSearchParams(filter.category ? { category: filter.category } : {});
  return <>
    <PageHeader title="Contatti attività"
      subtitle={`${usage.sent} di ${settings.daily_limit} email inviate oggi (ora di Roma)`} />
    <div className="space-y-5">
      {!settings.enabled && <Notice>L’invio manuale è disattivato.</Notice>}
      {!senderReady && <Notice tone="error">L’invio è bloccato finché i dati del mittente sono in bozza.{" "}
        <a href="#dati-mittente" className="underline">Quali dati completare</a>
      </Notice>}
      <Panel title="Impostazioni di invio">
        <OutreachSettingsForm enabled={settings.enabled} limit={settings.daily_limit} />
        <p className="mt-3 text-sm text-lagoon-700">Invio dal lunedì al venerdì, dalle 9:00 alle 18:00 (ora di Roma).</p>
        {usage.used > usage.sent && <p className="mt-2 text-sm text-lagoon-700">
          {usage.used - usage.sent} invii in corso o da verificare contano nel limite di oggi.
        </p>}
        {!senderReady && <p id="dati-mittente" className="mt-4 scroll-mt-5 text-sm text-lagoon-700">
          In <code>src/lib/legal.ts</code> inserisci ragione sociale, partita IVA, indirizzo ed email privacy. Quando i dati sono verificati, imposta <code>isDraft</code> a <code>false</code>.
        </p>}
      </Panel>
      <nav aria-label="Contatti per stato" className="flex flex-wrap gap-2">
        {counts.length > 0 && <Link href={`/admin/outreach?${allParams}`} aria-current={!filter.status ? "page" : undefined}
          className={buttonClass(filter.status ? "ghost" : "primary", "sm")}>Tutti · {counts.reduce((sum, item) => sum + item.count, 0)}</Link>}
        {Object.entries(statusLabel).map(([status, label]) => {
          const params = new URLSearchParams({ status });
          if (filter.category) params.set("category", filter.category);
          return <Link key={status} href={`/admin/outreach?${params}`} aria-current={filter.status === status ? "page" : undefined}
            className={buttonClass(filter.status === status ? "primary" : "ghost", "sm")}>
            {label} · {counts.find((item) => item.status === status)?.count ?? 0}
          </Link>;
        })}
      </nav>
      <Panel>
        <form className="mb-5 flex flex-wrap items-end gap-3">
          {filter.status && <input type="hidden" name="status" value={filter.status} />}
          <Field label="Categoria">
            <select name="category" className={inputClass} defaultValue={filter.category}>
              <option value="">Tutte le categorie</option>
              {categories.map(({ category }) => <option key={category}>{category}</option>)}
            </select>
          </Field>
          <button className={buttonClass("ghost")}>Filtra</button>
        </form>
        <OutreachQueue contacts={contacts} enabled={settings.enabled && senderReady} dailyLimit={settings.daily_limit} />
      </Panel>
      <Panel title="Recapiti esclusi">
        {suppressions.length ? <ul className="divide-y divide-lagoon-900/10 text-sm">
          {suppressions.map(({ email, reason, created_at }) => <li key={email} className="flex flex-wrap gap-x-3 gap-y-1 py-2">
            <span className="break-all font-medium">{email}</span>
            <span>{suppressionLabel[reason]} · {formatDate(created_at)}</span>
          </li>)}
        </ul> : <p className="text-sm text-lagoon-700">Nessun recapito escluso.</p>}
      </Panel>
    </div>
  </>;
}
