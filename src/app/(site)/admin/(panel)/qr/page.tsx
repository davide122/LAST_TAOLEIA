import { SourceStats } from "@/features/admin/SourceStats";
import { PageHeader, Panel } from "@/features/admin/ui";
import { listActivityChoices } from "@/server/admin/activities";
import { listSourceStats, sourceKinds } from "@/server/admin/sources";
import { requireAdminPage } from "@/server/auth/guard";
import { SourceForm } from "./SourceForm";

export default async function QrSourcesPage() {
  await requireAdminPage();
  const [sources, activities] = await Promise.all([listSourceStats(), listActivityChoices()]);
  return <>
    <PageHeader title="QR code e sorgenti" subtitle="Crea un codice da esporre in hotel, B&B o punti informativi." />
    <div className="space-y-5">
      <Panel title="Ultimi 30 giorni per sorgente"><SourceStats sources={sources} showUrls /></Panel>
      <Panel title="Nuova sorgente"><SourceForm activities={activities} kinds={Object.entries(sourceKinds)} /></Panel>
    </div>
  </>;
}
