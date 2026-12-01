"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { LogoutButton } from "./LogoutButton";

const NAV = [
  { href: "/admin", label: "Panoramica" },
  { href: "/admin/activities", label: "Attività" },
  { href: "/admin/keywords", label: "Categorie e parole chiave" },
  { href: "/admin/itineraries", label: "Itinerari" },
  { href: "/admin/conversations", label: "Conversazioni" },
  { href: "/admin/newsletter", label: "Newsletter" },
  { href: "/admin/users", label: "Amministratori" },
];

export function Sidebar({ email }: { email: string }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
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
        className={`${open ? "block" : "hidden"} bg-lagoon-900 text-sand-50 lg:sticky lg:top-0 lg:block lg:h-dvh lg:w-64 lg:shrink-0`}
      >
        <div className="flex h-full flex-col p-5">
          <Link href="/admin" className="hidden font-display text-2xl lg:block">
            Taoleia
          </Link>
          <p className="hidden text-xs text-sand-100/50 lg:block">Backoffice</p>
          <nav className="mt-6 flex-1 space-y-1">
            {NAV.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setOpen(false)}
                aria-current={isActive(item.href) ? "page" : undefined}
                className={`block rounded-xl px-3 py-2 text-sm transition ${
                  isActive(item.href) ? "bg-sand-50 font-medium text-lagoon-900" : "text-sand-100/80 hover:bg-sand-50/10"
                }`}
              >
                {item.label}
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
