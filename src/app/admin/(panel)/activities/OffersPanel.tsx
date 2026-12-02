import { ActionButton } from "@/features/admin/forms";
import { OFFER_REMAINING } from "@/lib/i18n";
import { OfferStatus } from "@/features/admin/OfferStatus";
import { Panel } from "@/features/admin/ui";
import type { AdminOffer } from "@/server/admin/offers";
import { deleteOfferAction } from "./offer-actions";
import { OfferForm } from "./OfferForm";

export function OffersPanel({ activityId, offers, canDelete }: { activityId: number; offers: AdminOffer[]; canDelete: boolean }) {
  return <div id="offerte-esclusive" className="scroll-mt-4">
    <Panel title="Offerte esclusive">
      <div className="space-y-4">
        {offers.map((offer) => <details key={offer.id} className="rounded-xl border border-lagoon-900/10 p-4">
          <summary className="cursor-pointer text-sm">
            <strong>{offer.title}</strong> · {offer.redemptions} utilizzi registrati
            {offer.remaining !== null && ` · ${OFFER_REMAINING.it(offer.remaining)}`}{" "}
            <OfferStatus offer={offer} />
          </summary>
          <div className="mt-4 space-y-3">
            <OfferForm activityId={activityId} offer={offer} />
            {canDelete && <ActionButton action={deleteOfferAction.bind(null, activityId, offer.id)} variant="danger"
              confirm={`Eliminare l’offerta “${offer.title}”?`}>Elimina offerta</ActionButton>}
          </div>
        </details>)}
        <details open={!offers.length}>
          <summary className="mb-3 cursor-pointer text-sm font-semibold">Nuova offerta</summary>
          <OfferForm activityId={activityId} />
        </details>
      </div>
    </Panel>
  </div>;
}
