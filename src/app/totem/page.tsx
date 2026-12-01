import type { Metadata } from "next";
import { TaoleiaApp } from "@/features/chat/TaoleiaApp";

export const metadata: Metadata = {
  title: "Taoleia",
  robots: { index: false, follow: false },
};

/**
 * Totem mode for a fixed tablet at a hotel desk or info point:
 * /totem?src=<slug>. Starts over by itself after 90 s without touches.
 */
export default async function Totem({ searchParams }: PageProps<"/totem">) {
  const src = (await searchParams).src;
  const source = typeof src === "string" && /^[a-z0-9][a-z0-9-]{0,62}$/.test(src) ? src : undefined;
  return <TaoleiaApp kiosk source={source ?? "totem"} />;
}
