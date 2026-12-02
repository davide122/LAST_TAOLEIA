import { WEEKDAYS_IT } from "@/lib/availability";
import { PLACE_KINDS, PlaceKindSchema } from "@/lib/place-kinds";
import { formatMoney } from "./ui";
import type { AuditEntry } from "@/server/admin/review";

const labels: Record<string, string> = {
  id: "Identificativo", activity_id: "Attività", name: "Nome", title: "Titolo", category: "Categoria", description: "Descrizione",
  email: "Email", address: "Indirizzo", phone_number: "Telefono", website: "Sito web", google_maps_url: "Link Google Maps",
  latitude: "Latitudine", longitude: "Longitudine", audio_guide_text: "Audioguida", menu: "Menu", prices: "Prezzi",
  opening_hours: "Orari", ticket_info: "Biglietti", offers: "Offerte", specialties: "Specialità", proposals: "Proposte",
  kind: "Tipo di luogo", attributes: "Dettagli del luogo", published: "Pubblicata", images: "Immagini", stops: "Tappe",
  amount_cents: "Importo", currency: "Valuta", paid_at: "Pagato il", period_start: "Inizio copertura", period_end: "Fine copertura",
  plan: "Piano", notes: "Note", verified_at: "Verificato il", verified_by: "Verificato da", keyword: "Parola chiave",
  translated_name: "Nome tradotto", category_name: "Nome categoria", keyword_id: "Parola chiave collegata",
  language_code: "Lingua", created_at: "Data di creazione", created_by: "Autore", role: "Ruolo",
  starts_at: "Inizio", ends_at: "Fine", venue_name: "Luogo", image_url: "URL immagine", ticket_url: "URL biglietti",
  price_label: "Prezzo", sponsored: "Sponsorizzato", translations: "Traduzioni", valid_from: "Valida dal", valid_to: "Valida fino al",
  redemptions: "Utilizzi", max_redemptions: "Utilizzi massimi", code: "Codice", active: "Attiva", slug: "Codice URL",
  discount_label: "Sconto o vantaggio", weekdays: "Giorni di validità", review_status: "Stato di approvazione", ended_at: "Terminata il",
  starts_on: "Dal", ends_on: "Al", weekday: "Giorno della settimana", reason: "Motivo",
  cover_image: "Copertina", audience: "Pubblico", days: "Giorni", duration_label: "Durata",
};
const internalFields = new Set(["id", "activity_id", "keyword_id", "verification_required", "created_by", "created_at", "partner_request_key"]);
const verbs = { create: "Creazione", update: "Modifica", delete: "Eliminazione" };

export function AuditDiff({ entry }: { entry: AuditEntry }) {
  const { action, changes } = entry;
  const showsLinkedActivity = entry.entity === "event" || entry.entity === "source";
  const fields = Object.entries(changes ?? {}).filter(([field]) =>
    !internalFields.has(field) || (field === "activity_id" && showsLinkedActivity),
  );
  return (
    <details className="min-w-0">
      <summary className="cursor-pointer rounded-lg py-1 text-sm font-medium [overflow-wrap:anywhere]">
        {verbs[action]} · {entry.summary}
        {entry.subject_key && entry.entity !== "category" && ` (${entry.subject_key.toUpperCase()})`}
        {action === "update" && fields.length > 0 && <span className="block text-xs font-normal text-lagoon-700">
          {fields.map(([field]) => label(field, entry.entity)).join(", ")}
        </span>}
      </summary>
      {!fields.length ? <p className="mt-2 text-sm text-lagoon-700">Dettaglio dei campi non disponibile.</p> : (
        <dl className="mt-3 space-y-3">
          {fields.map(([field, value]) => {
            const diff = value as { before: unknown; after: unknown };
            return <div key={field}>
              <dt className="mb-1 text-sm font-semibold">{label(field, entry.entity)}</dt>
              <dd className={action === "update" ? "grid gap-2 md:grid-cols-2" : ""}>
                {action !== "create" && <Value entity={entry.entity} field={field} side="Prima" value={action === "update" ? diff.before : value} />}
                {action !== "delete" && <Value entity={entry.entity} field={field} side="Dopo" value={action === "update" ? diff.after : value} />}
              </dd>
            </div>;
          })}
        </dl>
      )}
    </details>
  );
}

function label(field: string, entity: string) {
  if (entity === "closure" && field === "kind") return "Tipo di limitazione";
  if (entity === "source" && field === "kind") return "Tipo di sorgente";
  return labels[field] ?? field.replaceAll("_", " ");
}

const closureLabels = { closed: "Chiusura", full: "Al completo", weekly: "Chiusura settimanale" };
const offerReviews = { pending: "In attesa di approvazione", approved: "Approvata", rejected: "Rifiutata" };

function Value({ entity, field, side, value }: { entity: string; field: string; side: "Prima" | "Dopo"; value: unknown }) {
  let text: string;
  if (value === null || value === undefined || value === "") text = "—";
  else if (typeof value === "boolean") text = value ? "Sì" : "No";
  else if (field === "amount_cents" && typeof value === "number") text = formatMoney(value);
  else if (entity === "activity" && field === "kind") {
    const kind = PlaceKindSchema.safeParse(value);
    text = kind.success ? PLACE_KINDS[kind.data].label.it : String(value);
  } else if (entity === "closure" && field === "kind") text = closureLabels[value as keyof typeof closureLabels] ?? String(value);
  else if (field === "review_status") text = offerReviews[value as keyof typeof offerReviews] ?? String(value);
  else if (field === "weekday" && typeof value === "number") text = WEEKDAYS_IT[value - 1] ?? String(value);
  else if (field === "weekdays" && Array.isArray(value)) text = value.length ? value.map((day) => WEEKDAYS_IT[day - 1]).join(", ") : "Ogni giorno";
  else text = typeof value === "object" ? JSON.stringify(value, null, 2) : String(value);
  return (
    <div className={`min-w-0 rounded-lg p-2 text-sm ${side === "Prima" ? "bg-red-50" : "bg-emerald-50"}`}>
      <p className="mb-1 text-xs font-semibold">{side}</p>
      <p className="whitespace-pre-wrap [overflow-wrap:anywhere]">{text}</p>
    </div>
  );
}
