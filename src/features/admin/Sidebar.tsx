"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { CommandPalette } from "./CommandPalette";
import type { StaffRole } from "@/server/auth/guard";
import { LogoutButton } from "./LogoutButton";

const NAV = [
  { href: "/admin", label: "Panoramica" },
  { href: "/admin/activities", label: "Attività" },
  { href: "/admin/keywords", label: "Categorie e parole chiave" },
  { href: "/admin/itineraries", label: "Itinerari" },
  { href: "/admin/events", label: "Agenda eventi" },
  { href: "/admin/qr", label: "QR code e sorgenti" },
  { href: "/admin/conversations", label: "Conversazioni" },
  { href: "/admin/newsletter", label: "Newsletter" },
  { href: "/admin/bookings", label: "Prenotazioni", admin: true },
  { href: "/admin/partners", label: "Partner", admin: true },
  { href: "/admin/leads", label: "Richieste attività", admin: true },
  { href: "/admin/review", label: "Da controllare", admin: true },
  { href: "/admin/audit", label: "Registro modifiche", admin: true },
  { href: "/admin/users", label: "Amministratori", admin: true },
  { href: "/admin/settings", label: "Impostazioni", admin: true },
];

export function Sidebar({ email, role, reviewCount, newLeads }: { email: string; role: StaffRole; reviewCount?: number; newLeads?: number }) {
  const nav = NAV.filter((item) => !item.admin || role === "admin");
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const showNavigation = useCallback(() => setOpen(true), []);
  const isActive = (href: string) => (href === "/admin" ? pathname === href : pathname.startsWith(href));

  return (
    <>
      <div className="flex items-center justify-between bg-lagoon-900 px-4 py-3 text-sand-50 lg:hidden">
        <span className="font-display text-xl">Taoleia</span>
        <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} className="rounded-lg px-3 py-1.5 ring-1 ring-sand-50/20">
          Menu
        </button>
      </div>
      <aside
        className={`${open ? "block" : "hidden"} bg-lagoon-900 text-sand-50 lg:sticky lg:top-0 lg:block lg:h-dvh lg:overflow-auto lg:w-64 lg:shrink-0`}
      >
        <div className="flex min-h-full flex-col p-5">
          <Link href="/admin" className="hidden font-display text-2xl lg:block">
            Taoleia
          </Link>
          <p className="hidden text-xs text-sand-100/50 lg:block">Backoffice</p>
          <div className="mt-4"><CommandPalette pages={nav} onShow={showNavigation} /></div>
          <nav className="my-4 flex-1 space-y-1">
            {nav.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                prefetch={false}
                onClick={() => setOpen(false)}
                aria-current={isActive(item.href) ? "page" : undefined}
                className={`block rounded-xl px-3 py-2 text-sm transition ${
                  isActive(item.href) ? "bg-sand-50 font-medium text-lagoon-900" : "text-sand-100/80 hover:bg-sand-50/10"
                }`}
              >
                {item.href === "/admin/review" && reviewCount !== undefined
                  ? <ReviewCount initial={reviewCount} pathname={pathname} />
                  : item.href === "/admin/leads" && newLeads !== undefined
                    ? <span className="flex items-center justify-between gap-2">{item.label}
                      <Count value={newLeads} label="Nuove richieste" />
                    </span>
                    : item.label}
              </Link>
            ))}
          </nav>
          <div className="space-y-3 border-t border-sand-50/10 pt-4">
            <Link href="/" target="_blank" className="block text-sm text-sand-100/70 hover:text-sand-50">
              Apri il sito ↗
            </Link>
            <p className="truncate text-xs text-sand-100/50">{email}</p>
            <LogoutButton />
          </div>
        </div>
      </aside>
    </>
  );
}

function ReviewCount({ initial, pathname }: { initial: number; pathname: string }) {
  const [live, setLive] = useState<{ baseline: number; count: number } | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    async function update() {
      if (document.visibilityState !== "visible") return;
      try {
        const response = await fetch("/api/admin/review/count", { cache: "no-store", signal: controller.signal });
        if (response.ok) {
          const { count } = await response.json() as { count: number };
          if (!controller.signal.aborted) setLive({ baseline: initial, count });
        }
      } catch {
        // Keep the most recent count while the connection recovers.
      }
    }
    void update();
    const timer = window.setInterval(update, 20_000);
    document.addEventListener("visibilitychange", update);
    return () => {
      controller.abort();
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", update);
    };
  }, [initial, pathname]);
  const count = live?.baseline === initial ? live.count : initial;
  return <span className="flex items-center justify-between gap-2">Da controllare
    <Count value={count} label="Modifiche da controllare" />
  </span>;
}

function Count({ value, label }: { value: number; label: string }) {
  return <span aria-label={`${label}: ${value}`}
    className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold tabular-nums text-amber-900">{value}</span>;
}
