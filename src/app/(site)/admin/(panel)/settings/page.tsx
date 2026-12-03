import { requireAdminPage } from "@/server/auth/guard";
import { getPartnerSettings, showsPartnerLabels } from "@/server/settings";
import { ButtonLink, PageHeader, Panel } from "@/features/admin/ui";
import { PartnerSettingsForm } from "./PartnerSettingsForm";
import { PartnerToggle } from "./PartnerToggle";

export default async function SettingsPage() {
  await requireAdminPage("admin");
  const [enabled, settings] = await Promise.all([showsPartnerLabels(), getPartnerSettings()]);
  return (
    <>
      <PageHeader title="Impostazioni" />
      <Panel title="Trasparenza delle sponsorizzazioni" actions={<ButtonLink href="/come-funziona" prefetch={false}>Apri la pagina pubblica</ButtonLink>}>
        <PartnerToggle enabled={enabled} />
      </Panel>
      <Panel title="Area partner" className="mt-5"><PartnerSettingsForm {...settings} /></Panel>
    </>
  );
}
