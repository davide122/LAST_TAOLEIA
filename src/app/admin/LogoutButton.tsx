"use client";

import { useRouter } from "next/navigation";

export function LogoutButton() {
  const router = useRouter();
  return (
    <button
      type="button"
      onClick={async () => {
        await fetch("/api/admin/auth/logout", { method: "POST" });
        router.replace("/admin/login");
        router.refresh();
      }}
      className="rounded-full border border-lagoon-900/15 px-4 py-2 text-sm hover:bg-lagoon-900/5"
    >
      Esci
    </button>
  );
}
