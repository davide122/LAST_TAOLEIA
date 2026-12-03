import { requireAdminPage } from "@/server/auth/guard";
import { getCostReport } from "@/server/admin/costs";
import { dateInRome } from "@/server/sponsorship/dates";
import { PageHeader, Panel } from "@/features/admin/ui";
import { CostSettingsForm } from "./CostSettingsForm";

export const metadata = { title: "Costi AI" };

const FEATURES: Record<string, string> = {
  chat: "Chat dei visitatori",
  whatsapp: "WhatsApp",
  scheda: "Frase sulle schede",
  traduzioni: "Traduzioni schede",
  rassegna: "Rassegna stampa",
  outreach: "Contatti attività",
  voce: "Voce di Taoleia",
};

/** Euros; small amounts (a single chat costs fractions of a cent) keep enough decimals to be readable. */
const eur = (value: number) => {
  const digits = value === 0 || Math.abs(value) >= 1 ? 2 : Math.abs(value) >= 0.1 ? 3 : 4;
  return new Intl.NumberFormat("it-IT", { style: "currency", currency: "EUR", minimumFractionDigits: digits, maximumFractionDigits: digits }).format(value);
};
const num = (value: number) => new Intl.NumberFormat("it-IT", { maximumFractionDigits: 0 }).format(value);
const dayLabel = (day: string) => new Date(`${day}T12:00:00Z`).toLocaleDateString("it-IT", { day: "numeric", month: "short" });

export default async function CostsPage() {
  await requireAdminPage("admin");
  const today = dateInRome();
  let report;
  try {
    report = await getCostReport(today);
  } catch (error) {
    console.error("[admin] costs", error);
    return (
      <>
        <PageHeader title="Costi AI" />
        <Panel><p className="text-sm text-lagoon-800">Il conteggio dei costi non è ancora attivo su questo database: manca l’aggiornamento 014.</p></Panel>
      </>
    );
  }
  const r = report;
  const month = new Date(`${r.monthStart}T12:00:00Z`).toLocaleDateString("it-IT", { month: "long", year: "numeric" });
  const planSet = r.settings.elevenMonthlyEur > 0 || r.settings.elevenIncludedCredits > 0;
  const creditShare = r.elevenLabs.included ? Math.min(1, r.elevenLabs.credits / r.elevenLabs.included) : 0;
  const maxDay = Math.max(0.0001, ...r.days.map((d) => d.openAiEur + d.voiceEur));
  const margin = r.revenueEur - r.monthTotalEur;

  return (
    <>
      <PageHeader
        title="Costi AI"
        subtitle={<>Quanto spende Taoleia tra OpenAI (testo) ed ElevenLabs (voce), {month}.{r.trackingSince ? ` Dati raccolti dal ${dayLabel(r.trackingSince)}.` : ""}</>}
      />

      {!r.trackingSince && (
        <p className="mb-5 rounded-xl bg-lagoon-900/5 px-4 py-3 text-sm text-lagoon-900">
          Il conteggio è appena partito: i numeri compariranno con le prime conversazioni.
        </p>
      )}

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Spesa del mese finora" value={eur(r.monthTotalEur)} note={planSet ? "OpenAI + canone ElevenLabs" : "Solo OpenAI: inserisci il piano ElevenLabs qui sotto"} />
        <Stat label="Previsione a fine mese" value={eur(r.forecastEur)} note="Al ritmo dei giorni misurati" />
        <Stat label="Costo medio per conversazione" value={r.perConversationEur === null ? "—" : eur(r.perConversationEur)} note={`${num(r.conversations)} conversazioni da quando contiamo`} />
        <Stat label="Incassi del mese" value={eur(r.revenueEur)} note={r.revenueEur ? `Margine dopo i costi AI: ${eur(margin)}` : "Pagamenti verificati con data nel mese"} tone={margin < 0 ? "warn" : undefined} />
      </div>

      <div className="mt-5 grid gap-5 lg:grid-cols-2">
        <Panel title="OpenAI · testo">
          <p className="font-display text-3xl">{eur(r.openAi.eur)}</p>
          <p className="mt-1 text-sm text-lagoon-700">Previsione a fine mese {eur(r.openAi.forecastEur)} · modello a consumo, fatturato in dollari</p>
        </Panel>
        <Panel title="ElevenLabs · voce">
          <p className="font-display text-3xl">{num(r.elevenLabs.credits)} <span className="text-base text-lagoon-700">crediti{r.elevenLabs.included ? ` su ${num(r.elevenLabs.included)}` : ""}</span></p>
          {r.elevenLabs.included > 0 && (
            <div className="mt-3 h-2 overflow-hidden rounded-full bg-sand-200" role="meter" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(creditShare * 100)} aria-label="Crediti usati">
              <div className={`h-full rounded-full ${creditShare > 0.85 ? "bg-red-600" : "bg-terracotta-500"}`} style={{ width: `${creditShare * 100}%` }} />
            </div>
          )}
          <p className="mt-2 text-sm text-lagoon-700">
            Dal {dayLabel(r.periodStart)} (rinnovo) · {num(r.elevenLabs.characters)} caratteri letti ad alta voce
            {planSet && <> · canone {eur(r.elevenLabs.fee)}{r.elevenLabs.extra > 0 && <>, extra {eur(r.elevenLabs.extra)}</>}</>}
          </p>
        </Panel>
      </div>

      <Panel title="Ultimi 30 giorni" className="mt-5">
        <div className="mb-3 flex gap-4 text-xs text-lagoon-800">
          <span className="flex items-center gap-1.5"><span className="size-2.5 rounded-sm bg-lagoon-800" />OpenAI</span>
          <span className="flex items-center gap-1.5"><span className="size-2.5 rounded-sm bg-terracotta-400" />Voce{planSet ? "" : " (inserisci il piano per vederla in euro)"}</span>
        </div>
        <div className="flex h-40 items-end gap-[3px]" role="img" aria-label="Spesa giornaliera degli ultimi trenta giorni">
          {r.days.map((d) => {
            const total = d.openAiEur + d.voiceEur;
            return (
              <div key={d.day} className="group relative flex h-full min-w-0 flex-1 flex-col justify-end" title={`${dayLabel(d.day)}: ${eur(total)} (OpenAI ${eur(d.openAiEur)}, voce ${eur(d.voiceEur)} · ${num(d.credits)} crediti)`}>
                <div className="rounded-t-[2px] bg-terracotta-400" style={{ height: `${(d.voiceEur / maxDay) * 100}%` }} />
                <div className={`bg-lagoon-800 ${d.voiceEur ? "" : "rounded-t-[2px]"}`} style={{ height: `${(d.openAiEur / maxDay) * 100}%` }} />
              </div>
            );
          })}
        </div>
        <div className="mt-1 flex justify-between text-xs text-lagoon-700/70">
          <span>{dayLabel(r.days[0]!.day)}</span><span>Picco {eur(maxDay === 0.0001 ? 0 : maxDay)} al giorno</span><span>{dayLabel(r.days.at(-1)!.day)}</span>
        </div>
      </Panel>

      <Panel title="Per funzione, questo mese" className="mt-5">
        {r.features.length === 0 ? <p className="text-sm text-lagoon-700/70">Ancora nessuna chiamata registrata.</p> : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-left text-xs text-lagoon-700/70">
                <tr><th className="py-2 pr-3 font-medium">Funzione</th><th className="py-2 pr-3 font-medium">Servizio</th><th className="py-2 pr-3 text-right font-medium">Chiamate</th><th className="py-2 pr-3 text-right font-medium">Consumo</th><th className="py-2 text-right font-medium">Costo</th></tr>
              </thead>
              <tbody className="divide-y divide-lagoon-900/10">
                {r.features.map((f) => (
                  <tr key={`${f.provider}-${f.feature}`}>
                    <td className="py-2 pr-3">{FEATURES[f.feature] ?? f.feature}</td>
                    <td className="py-2 pr-3 text-lagoon-700">{f.provider === "openai" ? "OpenAI" : "ElevenLabs"}</td>
                    <td className="py-2 pr-3 text-right tabular-nums">{num(f.calls)}</td>
                    <td className="py-2 pr-3 text-right tabular-nums">{f.provider === "openai" ? `${num(f.tokens)} token` : `${num(f.credits)} crediti`}</td>
                    <td className="py-2 text-right tabular-nums">{f.provider === "elevenlabs" && !planSet ? "—" : eur(f.eur)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p className="mt-3 text-xs text-lagoon-700/70">
          Stima calcolata da Taoleia a ogni chiamata con i listini pubblici. Le frasi già pronunciate arrivano dalla cache e non costano.
          Per le cifre fatturate: <a className="underline" href="https://platform.openai.com/usage" target="_blank" rel="noopener">OpenAI</a> ·{" "}
          <a className="underline" href="https://elevenlabs.io/app/subscription" target="_blank" rel="noopener">ElevenLabs</a>.
        </p>
      </Panel>

      <Panel title="Prezzi dei servizi" className="mt-5">
        <CostSettingsForm settings={r.settings} />
      </Panel>
    </>
  );
}

function Stat({ label, value, note, tone }: { label: string; value: string; note: string; tone?: "warn" }) {
  return (
    <div className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-lagoon-900/5">
      <p className="text-xs font-medium text-lagoon-700">{label}</p>
      <p className={`mt-1 font-display text-2xl tabular-nums ${tone === "warn" ? "text-red-700" : ""}`}>{value}</p>
      <p className="mt-1 text-xs text-lagoon-700/70">{note}</p>
    </div>
  );
}
