import { ActionButton } from "@/features/admin/forms";
import { SponsorshipBadge } from "@/features/admin/SponsorshipBadge";
import { Badge, formatCalendarDate, formatMoney, Panel } from "@/features/admin/ui";
import type { getActivitySponsorship } from "@/server/admin/sponsorship";
import { deletePaymentAction } from "./actions";
import { verifyPaymentAction } from "../review/actions";
import { PaymentForm } from "./PaymentForm";

export function SponsorshipPanel({ activityId, today, data }: {
  activityId: number; today: string; data: Awaited<ReturnType<typeof getActivitySponsorship>>;
}) {
  const end = new Date(today);
  end.setUTCDate(end.getUTCDate() + 29);
  const defaultEnd = end.toISOString().slice(0, 10);
  const { payments, dates, weight } = data;
  return (
    <div id="sponsorizzazione" className="scroll-mt-6">
      <Panel title="Sponsorizzazione" actions={<SponsorshipBadge {...dates} />}>
        <div className="mb-5">
          <div className="mb-1 flex justify-between text-sm">
            <span>Peso attuale</span>
            <span className="tabular-nums">{Math.round(weight * 100)}%</span>
          </div>
          <div
            role="meter"
            aria-label="Peso attuale"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(weight * 100)}
            className="h-2 overflow-hidden rounded-full bg-lagoon-900/5"
          >
            <div className="h-full rounded-full bg-lagoon-700" style={{ width: `${weight * 100}%` }} />
          </div>
        </div>

        <h3 className="text-sm font-semibold">Pagamenti registrati</h3>
        {payments.length === 0 ? (
          <p className="mt-1 text-sm text-lagoon-700/70">Nessun pagamento registrato.</p>
        ) : (
          <ul className="mt-2 divide-y divide-lagoon-900/10 text-sm">
            {payments.map((payment) => (
              <li key={payment.id} className="space-y-1 py-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-semibold tabular-nums">{formatMoney(payment.amount_cents, payment.currency)}</p>
                    <p className="text-xs text-lagoon-700/70">Pagato il {formatCalendarDate(payment.paid_at)}</p>
                  </div>
                  <ActionButton
                    action={deletePaymentAction.bind(null, activityId, payment.id)}
                    confirm={`Eliminare il pagamento di ${formatMoney(payment.amount_cents, payment.currency)} del ${formatCalendarDate(payment.paid_at)}?`}
                    variant="danger"
                    successMessage="Pagamento eliminato."
                  >
                    Elimina
                  </ActionButton>
                </div>
                {!payment.verified && <div className="flex flex-wrap items-center gap-2">
                  <Badge tone="warn">Da verificare</Badge>
                  <ActionButton action={verifyPaymentAction.bind(null, activityId, payment.id)} variant="primary"
                    confirm="Verificare questo incasso e includerlo nei report?">Verifica pagamento</ActionButton>
                </div>}
                <p>Dal {formatCalendarDate(payment.period_start)} al {formatCalendarDate(payment.period_end)}</p>
                {payment.plan && <p className="break-words">Piano {payment.plan}</p>}
                {payment.notes && <p className="whitespace-pre-wrap break-words">{payment.notes}</p>}
                <p className="break-words text-xs text-lagoon-700/70">
                  {payment.recorded_by ? `Registrato da ${payment.recorded_by}` : "Autore non disponibile"}
                </p>
                {payment.currency === "EUR" && payment.verified && (
                  <details className="mt-2">
                    <summary className="cursor-pointer text-xs underline">Modifica</summary>
                    <div className="mt-3 rounded-xl bg-sand-50 p-3">
                      <PaymentForm activityId={activityId} today={today} defaultEnd={defaultEnd} payment={payment} />
                    </div>
                  </details>
                )}
              </li>
            ))}
          </ul>
        )}
        <div className="mt-5 border-t border-lagoon-900/10 pt-5">
          <PaymentForm activityId={activityId} today={today} defaultEnd={defaultEnd} />
        </div>
      </Panel>
    </div>
  );
}
