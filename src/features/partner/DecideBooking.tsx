"use client";

import { useActionState } from "react";
import { decideBookingAction } from "@/app/(site)/partner/actions";
import { initialState } from "@/features/admin/action-state";
import { ActionMessage } from "@/features/admin/forms";
import { Button } from "@/features/admin/ui";

export function DecideBooking({ id, canDecide }: { id: number; canDecide: boolean }) {
  const [state, action, pending] = useActionState(decideBookingAction.bind(null, id), initialState);
  return <form action={action} className="space-y-2">
    <ActionMessage state={state} />
    {canDecide && <div className="flex flex-wrap gap-2">
      <Button size="sm" type="submit" name="decision" value="confirmed" disabled={pending}>Conferma</Button>
      <Button size="sm" type="submit" name="decision" value="declined" variant="danger" disabled={pending}>Rifiuta</Button>
    </div>}
  </form>;
}
