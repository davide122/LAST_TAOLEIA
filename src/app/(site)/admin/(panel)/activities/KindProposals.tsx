import Link from "next/link";
import { ActionButton } from "@/features/admin/forms";
import { ButtonLink, Panel } from "@/features/admin/ui";
import { PLACE_KINDS } from "@/lib/place-kinds";
import type { previewPlaceKinds } from "@/server/admin/classification";
import { classifyActivitiesAction } from "./actions";

export function KindProposals({ rows, version }: Awaited<ReturnType<typeof previewPlaceKinds>>) {
  const count = rows.filter(({ kind }) => kind !== null).length;
  return <section id="proposte-tipologie" className="mb-5 scroll-mt-4">
    <Panel title="Proposte di classificazione" actions={<ButtonLink href="/admin/activities" variant="ghost">Chiudi anteprima</ButtonLink>}>
      {rows.length ? <>
        <p className="mb-3 text-sm text-lagoon-700">Proposte dalla categoria o dal nome per {count} di {rows.length} attività. Le righe «Da valutare» richiedono una scelta manuale.</p>
        <div className="max-h-[34rem] overflow-auto">
          <table className="w-full text-left text-sm">
            <thead className="sticky top-0 bg-sand-50">
              <tr><th scope="col" className="p-2">Attività</th><th scope="col" className="p-2">Categoria</th><th scope="col" className="p-2">Tipologia proposta</th></tr>
            </thead>
            <tbody className="divide-y divide-lagoon-900/10">
              {rows.map((row) => <tr key={row.id}>
                <th scope="row" className="p-2 font-medium"><Link href={`/admin/activities/${row.id}`} className="underline">{row.name}</Link></th>
                <td className="p-2">{row.category ?? "—"}</td>
                <td className="p-2">{row.kind ? PLACE_KINDS[row.kind].label.it : "Da valutare"}</td>
              </tr>)}
            </tbody>
          </table>
        </div>
        {count > 0 && <div className="mt-4">
          <ActionButton action={classifyActivitiesAction.bind(null, version)} variant="primary" size="md"
            confirm={count === 1 ? "Applicare la tipologia proposta?" : `Applicare le ${count} tipologie proposte?`}>
            Applica classificazione
          </ActionButton>
        </div>}
      </> : <p className="text-sm text-lagoon-700">Tutte le attività hanno una tipologia.</p>}
    </Panel>
  </section>;
}
