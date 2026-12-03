import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import type { ReactNode } from "react";
import type { Lang } from "@/lib/i18n";
import { siteUrl } from "@/lib/site";
import { splashStartupImages } from "@/lib/splash";
import "./globals.css";

const fraunces = localFont({ src: "./fonts/fraunces-latin.woff2", weight: "100 900", variable: "--font-fraunces", display: "swap", adjustFontFallback: "Times New Roman" });
const inter = localFont({ src: "./fonts/inter-latin.woff2", weight: "100 900", variable: "--font-inter", display: "swap" });

export const siteTitle = "Taoleia · Your concierge in Taormina";
export const siteDescription =
  "Taoleia is the virtual concierge of That's Taormina: ask by voice or text about places, food, beaches, history and events in Taormina.";

export const siteMetadata: Metadata = {
  metadataBase: new URL(siteUrl()),
  title: siteTitle,
  description: siteDescription,
  icons: {
    icon: [
      { url: "/favicon-32x32.png", sizes: "32x32", type: "image/png" },
      { url: "/favicon-16x16.png", sizes: "16x16", type: "image/png" },
    ],
    apple: "/apple-touch-icon.png",
  },
  appleWebApp: { capable: true, title: "Taoleia", statusBarStyle: "black-translucent", startupImage: splashStartupImages() },
};

export const siteViewport: Viewport = {
  themeColor: "#082c33",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export function Document({ lang, children }: { lang: Lang; children: ReactNode }) {
  return (
    <html lang={lang} className={`${fraunces.variable} ${inter.variable} h-full antialiased`}>
      <body className="min-h-full">{children}</body>
    </html>
  );
}
