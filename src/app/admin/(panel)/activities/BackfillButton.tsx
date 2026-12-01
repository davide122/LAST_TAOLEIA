"use client";

import { useActionState } from "react";
import { ActionMessage, SubmitButton } from "@/features/admin/forms";
import { initialState } from "@/features/admin/action-state";
import { backfillCoordinatesAction } from "./actions";

/** Resolves map positions for every activity whose Maps link is a short link. */
export function BackfillButton({ missing }: { missing: number }) {
  const [state, action] = useActionState(backfillCoordinatesAction, initialState);
  return (
    <form action={action} className="space-y-2">
      <SubmitButton variant="ghost" pendingLabel="Recupero posizioni…">
        Aggiorna posizioni sulla mappa ({missing})
      </SubmitButton>
      <ActionMessage state={state} />
    </form>
  );
}
