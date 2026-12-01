import { requireAdminPage } from "@/server/auth/guard";
import { Sidebar } from "@/features/admin/Sidebar";

export const dynamic = "force-dynamic";

export default async function PanelLayout({ children }: LayoutProps<"/admin">) {
  const session = await requireAdminPage();
  return (
    <div className="admin-shell min-h-dvh bg-sand-100 text-lagoon-900 lg:flex">
      <Sidebar email={session.email} role={session.role} />
      <main className="min-w-0 flex-1 p-5 sm:p-8">
        <div className="mx-auto max-w-6xl">{children}</div>
      </main>
    </div>
  );
}
