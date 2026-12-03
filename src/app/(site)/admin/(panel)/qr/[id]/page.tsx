import Link from "next/link";
import { notFound } from "next/navigation";
import { PrintButton } from "@/features/admin/PrintButton";
import { ButtonLink, PageHeader } from "@/features/admin/ui";
import { getSource, sourceKinds } from "@/server/admin/sources";
import { EntityId } from "@/server/admin/validation";
import { requireAdminPage } from "@/server/auth/guard";
import { qrDrawing, sourceUrl } from "@/server/qr/svg";
import "./print.css";

export default async function PrintSourcePage({ params, searchParams }: PageProps<"/admin/qr/[id]">) {
  await requireAdminPage();
  const id = EntityId.safeParse(Number((await params).id)).data;
  if (!id) notFound();
  const source = await getSource(id);
  if (!source) notFound();
  const kiosk = (await searchParams).mode === "totem";
  const url = sourceUrl(source.slug, kiosk);
  const drawing = qrDrawing(url);
  return <div className="qr-print-view">
    <div className="qr-controls">
      <Link href="/admin/qr" className="text-sm underline">← QR code e sorgenti</Link>
      <PageHeader title={source.name} subtitle={sourceKinds[source.kind]} actions={<PrintButton />} />
      <dl className="mb-4 space-y-3 text-sm">
        <div><dt className="font-semibold">URL visitatori</dt><dd><a className="break-all underline" href={sourceUrl(source.slug)}>{sourceUrl(source.slug)}</a></dd></div>
        <div><dt className="font-semibold">URL totem</dt><dd><a className="break-all underline" href={sourceUrl(source.slug, true)}>{sourceUrl(source.slug, true)}</a></dd></div>
        {source.activity_name && <div><dt className="font-semibold">Attività collegata</dt><dd>{source.activity_name}</dd></div>}
        {source.notes && <div><dt className="font-semibold">Note</dt><dd className="whitespace-pre-wrap">{source.notes}</dd></div>}
      </dl>
      <div className="mb-5 flex flex-wrap gap-2">
        <ButtonLink href={`/admin/qr/${id}`} variant={kiosk ? "ghost" : "primary"}>QR visitatori</ButtonLink>
        <ButtonLink href={`/admin/qr/${id}?mode=totem`} variant={kiosk ? "primary" : "ghost"}>QR totem</ButtonLink>
      </div>
    </div>
    <article className="qr-card mx-auto flex max-w-sm flex-col items-center justify-center rounded-2xl bg-sand-50 p-7 text-center text-lagoon-950 ring-1 ring-lagoon-900/10">
      <p className="font-display text-5xl">Taoleia</p>
      <h2 className="mt-2 text-lg font-semibold">Il tuo concierge a Taormina</h2>
      <svg className="my-4 h-auto w-full max-w-60" viewBox={`0 0 ${drawing.size} ${drawing.size}`}
        role="img" aria-label="Codice QR Taoleia" shapeRendering="crispEdges">
        <rect width={drawing.size} height={drawing.size} fill="#fff" />
        <path d={drawing.path} fill="#000" />
      </svg>
      <p className="font-semibold">{kiosk ? "Scansiona per aprire il totem" : "Scansiona per parlare con Taoleia"}</p>
      <p className="mt-2 max-w-full break-all text-xs">{url}</p>
    </article>
  </div>;
}
