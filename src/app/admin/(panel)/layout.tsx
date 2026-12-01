import { requireAdminPage } from "@/server/auth/guard";
import { Sidebar } from "@/features/admin/Sidebar";

import { ActionToastProvider } from "@/features/admin/ActionToast";
import { countNewLeads } from "@/server/admin/leads";
import { countPendingReview } from "@/server/admin/review";

export const dynamic = "force-dynamic";

export default async function PanelLayout({ children }: LayoutProps<"/admin">) {
  const session = await requireAdminPage();
  const [reviewCount, newLeads] = session.role === "admin"
    ? await Promise.all([countPendingReview(), countNewLeads()]) : [undefined, undefined];
  return (
    <ActionToastProvider>
      <div className="admin-shell min-h-dvh bg-sand-100 text-lagoon-900 lg:flex">
        <Sidebar email={session.email} role={session.role} reviewCount={reviewCount} newLeads={newLeads} />
        <main className="min-w-0 flex-1 p-5 sm:p-8">
          <div className="mx-auto max-w-6xl">{children}</div>
        </main>
      </div>
    </ActionToastProvider>
  );
}
