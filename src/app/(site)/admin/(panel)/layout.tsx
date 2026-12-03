import { requireAdminPage } from "@/server/auth/guard";
import { Sidebar } from "@/features/admin/Sidebar";

import { ActionToastProvider } from "@/features/admin/ActionToast";
import { countNewLeads } from "@/server/admin/leads";
import { countPendingReview } from "@/server/admin/review";
import { countPendingBookings } from "@/server/bookings/repository";

export const dynamic = "force-dynamic";

export default async function PanelLayout({ children }: LayoutProps<"/admin">) {
  const session = await requireAdminPage();
  const [reviewCount, newLeads, pendingBookings] = await Promise.all([
    session.role === "admin" ? countPendingReview() : undefined,
    session.role === "admin" ? countNewLeads() : undefined,
    countPendingBookings(),
  ]);
  return (
    <ActionToastProvider>
      <div className="admin-shell min-h-dvh bg-sand-100 text-lagoon-900 lg:flex">
        <Sidebar email={session.email} role={session.role} reviewCount={reviewCount} newLeads={newLeads} pendingBookings={pendingBookings} />
        <main className="min-w-0 flex-1 p-5 sm:p-8">
          <div className="mx-auto max-w-6xl">{children}</div>
        </main>
      </div>
    </ActionToastProvider>
  );
}
