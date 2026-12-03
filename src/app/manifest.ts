import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Taoleia · La tua concierge a Taormina",
    short_name: "Taoleia",
    description: "Chiedi a voce o per iscritto luoghi, sapori, spiagge e storia di Taormina.",
    id: "/",
    start_url: "/?source=pwa",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#061f24",
    theme_color: "#082c33",
    lang: "it",
    categories: ["travel", "navigation", "lifestyle"],
    icons: [
      { src: "/android-chrome-192x192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/android-chrome-512x512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/maskable-512x512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
