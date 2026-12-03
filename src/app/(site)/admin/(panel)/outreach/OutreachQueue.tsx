"use client";

import Link from "next/link";
import { useState, useTransition, type SubmitEvent } from "react";
import { askConfirm } from "@/features/admin/confirm";
import { Badge, buttonClass, EmptyState, Field, formatDate, inputClass, Notice } from "@/features/admin/ui";
import { OUTREACH_BATCH_CAP, type OutreachBatch } from "@/lib/outreach-batch";
import type { listContacts } from "@/server/outreach/contacts";
import { planOutreachAction, sendOutreachBatchAction } from "./actions";
import { InlineOutreachEmail } from "./OutreachForms";
import { statusLabel } from "./status";

const outcomeLabel = { sent: "Inviata", skipped: "Saltata", failed: "Non riuscita" } as const;

export function OutreachQueue({ contacts, enabled, dailyLimit }: {
  contacts: Awaited<ReturnType<typeof listContacts>>;
  enabled: boolean;
  dailyLimit: number;
}) {
  const max = Math.min(dailyLimit, OUTREACH_BATCH_CAP);
  const [mode, setMode] = useState<"selected" | "next">("selected");
  const [selected, setSelected] = useState<number[]>([]);
  const readySelection = contacts.filter((contact) => !contact.skip_reason && selected.includes(contact.id)).map(({ id }) => id);
  const [result, setResult] = useState<OutreachBatch | null>(null);
  const [pending, startTransition] = useTransition();
  const canSend = enabled && !pending;

  function submitBatch(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canSend || (mode === "selected" && !readySelection.length)) return;
    const selection = mode === "selected" ? { ids: readySelection } : { next: Number(new FormData(event.currentTarget).get("next")) };
    setResult(null);
    startTransition(async () => {
      try {
        const plan = await planOutreachAction(selection);
        if (!plan.recipients.length) {
          setResult(plan);
          return;
        }

        const names = plan.recipients.map(({ business_name }) => `• ${business_name}`).join("\n");
        const count = plan.recipients.length;
        const summary = count === 1 ? "Verrà inviata 1 email a questa attività." : `Verranno inviate ${count} email a queste attività.`;
        const omitted = plan.outcomes.length ? `\n\nContatti che verranno saltati: ${plan.outcomes.length}.` : "";
        if (!await askConfirm({ title: "Conferma invio del lotto", message: `${summary}\n\n${names}${omitted}`, confirmLabel: "Invia lotto", danger: true })) return;

        const batch = await sendOutreachBatchAction(plan.recipients.map(({ id, updated_at }) => ({ id, updated_at })));
        setResult({ message: batch.message, outcomes: [...batch.outcomes, ...plan.outcomes] });
        setSelected([]);
      } catch {
        setResult({ message: "Operazione interrotta. Verifica lo stato dei contatti nelle schede.", outcomes: [] });
      }
    });
  }

  return <>
    <form onSubmit={submitBatch} className="mb-5 space-y-3 rounded-xl bg-sand-50 p-4">
      <fieldset disabled={!canSend} className="flex flex-wrap items-end gap-x-5 gap-y-3">
        <legend className="mb-2 text-sm font-semibold">Destinatari del lotto</legend>
        <label className="flex min-h-10 items-center gap-2 text-sm">
          <input type="radio" name="mode" checked={mode === "selected"} onChange={() => setMode("selected")} />
          Selezionati ({readySelection.length})
        </label>
        <label className="flex min-h-10 items-center gap-2 text-sm">
          <input type="radio" name="mode" checked={mode === "next"} onChange={() => setMode("next")} />
          Prossimi in coda
        </label>
        {mode === "next" && <Field label="Numero di contatti">
          <input name="next" type="number" min={1} max={max} required defaultValue={max} className={`${inputClass} w-24`} />
        </Field>}
        <button type="submit" className={buttonClass("accent")} disabled={!canSend || (mode === "selected" && (!readySelection.length || readySelection.length > max))}>
          {pending ? "Lotto in corso…" : "Invia lotto"}
        </button>
      </fieldset>
      <p className="text-sm text-lagoon-700">Fino a {max} email per lotto. Per i contatti rimasti, invia un altro lotto.</p>
    </form>

    {result && <section aria-label="Esito del lotto" aria-live="polite" className="mb-5 space-y-3">
      {result.message && <Notice>{result.message}</Notice>}
      {result.outcomes.length > 0 && <>
        <h3 className="text-sm font-semibold">
          {result.outcomes.filter(({ status }) => status === "sent").length} inviate · {result.outcomes.filter(({ status }) => status === "skipped").length} saltate · {result.outcomes.filter(({ status }) => status === "failed").length} non riuscite
        </h3>
        <ul className="divide-y divide-lagoon-900/10 rounded-xl bg-sand-50 px-4 text-sm">
          {result.outcomes.map(({ id, business_name, status, reason }) => <li key={id} className="flex flex-wrap items-baseline gap-x-3 gap-y-1 py-2">
            <Link href={`/admin/outreach/${id}`} className="font-medium text-terracotta-600 hover:underline">{business_name}</Link>
            <Badge tone={status === "sent" ? "good" : status === "failed" ? "warn" : "neutral"}>{outcomeLabel[status]}</Badge>
            {reason && <span>{reason}</span>}
          </li>)}
        </ul>
      </>}
    </section>}

    {contacts.length === 0 ? <EmptyState title="Nessun contatto da mostrare" /> :
      <div className="overflow-x-auto">
        <table className="w-full min-w-[46rem] text-left text-sm">
          <thead className="border-b border-lagoon-900/10 text-lagoon-700">
            <tr>{["Seleziona", "Attività", "Zona", "Email", "Stato", "Inviata il"].map((label) => <th scope="col" key={label} className="px-2 py-2">{label}</th>)}</tr>
          </thead>
          <tbody className="divide-y divide-lagoon-900/10">
            {contacts.map((contact) => <tr key={contact.id}>
              <td className="px-2 py-3 text-center">
                {!contact.skip_reason && <input type="checkbox" aria-label={`Seleziona ${contact.business_name}`}
                  checked={readySelection.includes(contact.id)}
                  disabled={!canSend || mode !== "selected" || (readySelection.length >= max && !readySelection.includes(contact.id))}
                  onChange={(event) => {
                    const checked = event.currentTarget.checked;
                    setSelected(checked ? [...readySelection, contact.id] : readySelection.filter((id) => id !== contact.id));
                  }} />}
              </td>
              <th scope="row" className="px-2 py-3 font-medium">
                <Link href={`/admin/outreach/${contact.id}`} className="text-terracotta-600 hover:underline">{contact.business_name}</Link>
                {contact.category && <p className="mt-0.5 text-xs text-lagoon-700">{contact.category}</p>}
              </th>
              <td className="px-2 py-3">{contact.zone ?? "—"}</td>
              <td className="min-w-60 px-2 py-3">
                {["new", "ready"].includes(contact.status) && !contact.sent_at && !contact.send_claimed_at
                  ? <InlineOutreachEmail key={contact.email ?? ""} id={contact.id} email={contact.email} business={contact.business_name} />
                  : contact.email ?? "—"}
              </td>
              <td className="px-2 py-3">
                <Badge tone={contact.send_claimed_at ? "warn" : "neutral"}>
                  {contact.send_claimed_at && contact.status === "ready" ? "Invio da verificare" : statusLabel[contact.status]}
                </Badge>
                {contact.status === "ready" && !contact.send_claimed_at && contact.skip_reason &&
                  <p className="mt-1 text-xs text-lagoon-700">{contact.skip_reason}</p>}
              </td>
              <td className="whitespace-nowrap px-2 py-3">{formatDate(contact.sent_at)}</td>
            </tr>)}
          </tbody>
        </table>
      </div>}
  </>;
}
