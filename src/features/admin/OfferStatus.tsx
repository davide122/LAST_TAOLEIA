import type { AdminOffer } from "@/server/admin/offers";
import { Badge } from "./ui";

export function OfferStatus({ offer }: { offer: AdminOffer }) {
  if (offer.ended) return <Badge>Terminata</Badge>;
  if (offer.review_status === "rejected") return <Badge>Rifiutata</Badge>;
  if (offer.expired) return <Badge>Scaduta</Badge>;
  if (offer.review_status === "pending") return <Badge tone="warn">In attesa di approvazione</Badge>;
  if (!offer.active) return <Badge>In pausa</Badge>;
  if (offer.upcoming) return <Badge>Programmata</Badge>;
  if (offer.remaining === 0) return <Badge>Utilizzi esauriti</Badge>;
  if (offer.redeemable) return <Badge tone="good">Disponibile</Badge>;
  return <Badge>Fuori dai giorni di validità</Badge>;
}
