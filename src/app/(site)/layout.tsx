import type { Metadata } from "next";
import { Document, siteMetadata, siteViewport } from "../root";
import { homeSocialPath, socialImage } from "@/lib/social-metadata";

export const metadata: Metadata = {
  ...siteMetadata,
  openGraph: { images: [socialImage(homeSocialPath, "Taoleia · That's Taormina")] },
};
export const viewport = siteViewport;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return <Document lang="it">{children}</Document>;
}
