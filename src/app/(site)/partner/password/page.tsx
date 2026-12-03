import { AccessForm } from "@/features/partner/AccessForm";
import { requirePartnerPage } from "@/server/partner/guard";

export default async function PartnerPasswordPage() {
  await requirePartnerPage(true);
  return <AccessForm changing />;
}
