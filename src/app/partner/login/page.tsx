import { redirect } from "next/navigation";
import { AccessForm } from "@/features/partner/AccessForm";
import { getPartnerSession } from "@/server/partner/guard";

export default async function PartnerLoginPage() {
  const session = await getPartnerSession();
  if (session) redirect(session.mustChangePassword ? "/partner/password" : "/partner");
  return <AccessForm />;
}
