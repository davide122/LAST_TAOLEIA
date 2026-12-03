"use client";

import { useOptimistic, useState, useTransition } from "react";
import { ActionMessage } from "@/features/admin/forms";
import { initialState } from "@/features/admin/action-state";
import { setPartnerLabelAction } from "./actions";

export function PartnerToggle({ enabled }: { enabled: boolean }) {
  const [optimistic, setOptimistic] = useOptimistic(enabled);
  const [pending, start] = useTransition();
  const [state, setState] = useState(initialState);
  return (
    <div className="space-y-3">
      <label className="flex items-center gap-3 text-sm font-medium">
        <input type="checkbox" role="switch" className="size-5 accent-lagoon-900" checked={optimistic} disabled={pending}
          onChange={(event) => {
            const checked = event.target.checked;
            start(async () => {
              setOptimistic(checked);
              try {
                setState(await setPartnerLabelAction(checked));
              } catch {
                setState({ ok: false, message: "Impossibile salvare l’impostazione." });
              }
            });
          }} />
        Mostra l’etichetta Partner
      </label>
      <p className="text-sm text-lagoon-700">L’etichetta identifica le attività con una sponsorizzazione attiva. Sulla mappa la modifica può richiedere alcuni minuti.</p>
      <ActionMessage state={state} />
    </div>
  );
}
