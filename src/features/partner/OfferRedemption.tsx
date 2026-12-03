"use client";

import { useActionState } from "react";
import { redeemOfferAction } from "@/app/(site)/partner/actions";
import { initialState } from "@/features/admin/action-state";
import { ActionMessage, SubmitButton } from "@/features/admin/forms";

export function PartnerOfferRedemption({ id, requestKey }: { id: number; requestKey: string }) {
  const [state, action] = useActionState(redeemOfferAction.bind(null, id, requestKey), initialState);
  return <form action={action} className="space-y-1">
    <SubmitButton pendingLabel="Registrazione…">Segna come utilizzata</SubmitButton>
    <ActionMessage state={state} />
  </form>;
}
