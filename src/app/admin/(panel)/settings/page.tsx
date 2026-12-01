import { requireAdminPage } from "@/server/auth/guard";
import { showsPartnerLabels } from "@/server/settings";
import { ButtonLink, PageHeader, Panel } from "@/features/admin/ui";
import { PartnerToggle } from "./PartnerToggle";

export default async function SettingsPage() {
  await requireAdminPage("admin");
  const enabled = await showsPartnerLabels();
  return (
    <>
      <PageHeader title="Impostazioni" />
      <Panel title="Trasparenza delle sponsorizzazioni" actions={<ButtonLink href="/come-funziona" prefetch={false}>Apri la pagina pubblica</ButtonLink>}>
        <PartnerToggle enabled={enabled} />
      </Panel>
    </>
  );
}
