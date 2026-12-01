import type { SponsorshipDates } from "@/server/admin/sponsorship";
import { Badge, formatCalendarDate } from "./ui";

export function SponsorshipBadge({ active_until, expired_on }: SponsorshipDates) {
  if (active_until) return <Badge tone="good">Attiva fino al {formatCalendarDate(active_until)}</Badge>;
  if (expired_on) return <Badge tone="warn">Scaduta il {formatCalendarDate(expired_on)}</Badge>;
  return <Badge>Nessuna</Badge>;
}
