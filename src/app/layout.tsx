import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import "./globals.css";
import { siteUrl } from "@/lib/site";

const fraunces = localFont({ src: "./fonts/fraunces-latin.woff2", weight: "100 900", variable: "--font-fraunces", display: "swap", adjustFontFallback: "Times New Roman" });
const inter = localFont({ src: "./fonts/inter-latin.woff2", weight: "100 900", variable: "--font-inter", display: "swap" });

export const metadata: Metadata = {
  // Absolute URLs for share previews (og:image) in production.
  metadataBase: new URL(siteUrl()),
  title: "Taoleia · Your concierge in Taormina",
  description:
    "Taoleia is the virtual concierge of That's Taormina: ask by voice or text about places, food, beaches, history and events in Taormina.",
  icons: {
    icon: [
      { url: "/favicon-32x32.png", sizes: "32x32", type: "image/png" },
      { url: "/favicon-16x16.png", sizes: "16x16", type: "image/png" },
    ],
    apple: "/apple-touch-icon.png",
  },
  appleWebApp: { capable: true, title: "Taoleia", statusBarStyle: "black-translucent" },
};

export const viewport: Viewport = {
  themeColor: "#082c33",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="it" className={`${fraunces.variable} ${inter.variable} h-full antialiased`}>
      <body className="min-h-full">{children}</body>
    </html>
  );
}
