import Link from "next/link";
import { sourceKinds, type TrafficStats } from "@/server/admin/sources";
import { sourceUrl } from "@/server/qr/svg";
import { EmptyState } from "./ui";

export function SourceStats({ sources, showUrls = false }: { sources: TrafficStats[]; showUrls?: boolean }) {
  if (!sources.length) return <EmptyState title="Nessuna sorgente QR" />;
  return <ul className="divide-y divide-lagoon-900/10">
    {sources.map((source) => <li key={source.id} className="grid gap-3 py-3 first:pt-0 last:pb-0 sm:grid-cols-2">
      <div className="min-w-0">
        <Link className="font-semibold hover:underline" href={`/admin/qr/${source.id}`}>{source.name}</Link>
        <p className="text-sm text-lagoon-700">{sourceKinds[source.kind]}{source.activity_name && ` · ${source.activity_name}`}</p>
        {showUrls && <div className="mt-1 flex flex-wrap gap-x-3 text-sm">
          <a className="break-all underline" href={sourceUrl(source.slug)} target="_blank" rel="noreferrer">{`/?src=${source.slug}`} ↗</a>
          <a className="break-all underline" href={sourceUrl(source.slug, true)} target="_blank" rel="noreferrer">{`/totem?src=${source.slug}`} ↗</a>
        </div>}
      </div>
      <dl className="grid grid-cols-3 gap-2 text-sm tabular-nums">
        <div><dt className="text-lagoon-700">Conversazioni</dt><dd className="font-semibold">{source.conversations}</dd></div>
        <div><dt className="text-lagoon-700">Domande</dt><dd className="font-semibold">{source.questions}</dd></div>
        <div><dt className="text-lagoon-700">Schede aperte</dt><dd className="font-semibold">{source.cards}</dd></div>
      </dl>
    </li>)}
  </ul>;
}
