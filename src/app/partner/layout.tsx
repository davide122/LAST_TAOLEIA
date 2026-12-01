import type { Metadata } from "next";

export const metadata: Metadata = { title: "Area partner · Taoleia", robots: { index: false, follow: false } };

export default function PartnerLayout({ children }: { children: React.ReactNode }) {
  return children;
}
