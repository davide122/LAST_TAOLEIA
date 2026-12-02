import type { Availability } from "@/lib/availability";
import { availabilityLabel, type Lang } from "@/lib/i18n";

export function AvailabilityBadge({ availability, lang }: { availability?: Availability; lang: Lang }) {
  const label = availabilityLabel(availability, lang);
  if (!label) return null;
  return <p className="mt-1 inline-block rounded-full bg-amber-100 px-2.5 py-1 text-xs font-semibold text-amber-900">{label}</p>;
}
