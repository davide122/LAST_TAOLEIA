"use client";

import { useActionState, useState } from "react";
import { initialState } from "@/features/admin/action-state";
import { ActionButton, ActionMessage, SubmitButton } from "@/features/admin/forms";
import { Badge, Button, Field, formatDate, inputClass, Panel } from "@/features/admin/ui";
import type { listPartnerAccounts } from "@/server/partner/accounts";
import { createPartnerAction, resetPartnerAction, setPartnerDisabledAction } from "./partner-actions";

export function PartnerAccounts({ activityId, accounts }: {
  activityId: number;
  accounts: Awaited<ReturnType<typeof listPartnerAccounts>>;
}) {
  const [password, setPassword] = useState<string | null>(null);
  const [state, create] = useActionState(async (previous: typeof initialState, form: FormData) => {
    const { password, ...result } = await createPartnerAction(activityId, previous, form);
    if (password) setPassword(password);
    return result;
  }, initialState);

  return <div id="account-partner" className="scroll-mt-4">
    <Panel title="Account area partner">
      <div className="space-y-4">
        {password && <div role="status" className="space-y-2 rounded-xl bg-amber-50 p-4 text-amber-900">
          <p className="text-sm">Copia la password temporanea. Viene mostrata una sola volta e scade al primo accesso.</p>
          <code className="block break-all font-mono">{password}</code>
          <Button size="sm" variant="ghost" onClick={() => setPassword(null)}>Nascondi password</Button>
        </div>}
        {accounts.length > 0 && <ul className="divide-y divide-lagoon-900/10">
          {accounts.map((account) => <li key={account.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
            <div className="min-w-0">
              <p className="break-all font-medium">{account.name} <Badge tone={account.disabled ? "warn" : "good"}>{account.disabled ? "Disabilitato" : "Attivo"}</Badge></p>
              <p className="break-all text-sm text-lagoon-700">{account.email}</p>
              {account.last_login_at && <p className="text-xs text-lagoon-700">Ultimo accesso {formatDate(account.last_login_at)}</p>}
            </div>
            <div className="flex flex-wrap gap-2">
              <ActionButton action={async () => {
                const { password, ...result } = await resetPartnerAction(activityId, account.id, initialState);
                if (password) setPassword(password);
                return result;
              }} confirm="Generare una nuova password temporanea e chiudere le sessioni attive?" size="sm">Reimposta password</ActionButton>
              <ActionButton action={setPartnerDisabledAction.bind(null, activityId, account.id, !account.disabled)}
                confirm={account.disabled ? undefined : "Disabilitare questo account e chiudere le sessioni attive?"}
                variant={account.disabled ? "ghost" : "danger"} size="sm">{account.disabled ? "Riabilita" : "Disabilita"}</ActionButton>
            </div>
          </li>)}
        </ul>}
        <form action={create} className="space-y-3">
          <ActionMessage state={state} />
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Nome"><input name="name" className={inputClass} minLength={2} maxLength={120} required /></Field>
            <Field label="Email"><input name="email" className={inputClass} type="email" maxLength={254} required /></Field>
          </div>
          <SubmitButton>Crea account partner</SubmitButton>
        </form>
      </div>
    </Panel>
  </div>;
}
