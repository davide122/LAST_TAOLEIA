"use client";

import { useState } from "react";
import { Button } from "@/features/admin/ui";

export function PartnerLogout() {
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);
  return <div className="text-right">
    <Button size="sm" variant="ghost" className="border-sand-50/35 text-sand-50 hover:bg-sand-50/10"
      disabled={pending} onClick={async () => {
        setPending(true);
        const res = await fetch("/api/partner/auth/logout", { method: "POST" }).catch(() => null);
        if (res?.ok || res?.status === 401) window.location.replace("/partner/login");
        else { setPending(false); setFailed(true); }
      }}>Esci</Button>
    {failed && <p role="alert" className="mt-1 text-xs text-sand-100">Uscita non riuscita. Riprova.</p>}
  </div>;
}
