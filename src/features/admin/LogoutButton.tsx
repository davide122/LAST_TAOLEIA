"use client";

import { confirmAdminNavigation } from "./unsaved";
import { useRouter } from "next/navigation";

export function LogoutButton() {
  const router = useRouter();
  return (
    <button
      type="button"
      onClick={async () => {
        if (!(await confirmAdminNavigation())) return;
        await fetch("/api/admin/auth/logout", { method: "POST" });
        router.replace("/admin/login");
        router.refresh();
      }}
      className="w-full rounded-xl px-3 py-2 text-left text-sm text-sand-100/80 ring-1 ring-sand-50/15 transition hover:bg-sand-50/10"
    >
      Esci
    </button>
  );
}
