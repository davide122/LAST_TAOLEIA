import type { NextConfig } from "next";

const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Permissions-Policy", value: "camera=(), geolocation=(self), microphone=(self)" },
];

const nextConfig: NextConfig = {
  experimental: { globalNotFound: true },
  // Some messaging previews use a browser-like user agent and only read the head.
  htmlLimitedBots: /.*/,
  turbopack: {
    rules: {
      "globals.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  webpack(config) {
    // Compile the same Tailwind entry when building with the Webpack fallback.
    config.module.rules.unshift({
      test: /[\/]src[\/]app[\/]globals\.css$/,
      enforce: "pre",
      use: ["@tailwindcss/turbopack"],
    });
    return config;
  },
  async headers() {
    return [
      { source: "/:path*", headers: securityHeaders },
      ...["/partner/:path*", "/api/partner/:path*"].map((source) => ({
        source, headers: [{ key: "Cache-Control", value: "private, no-store" }],
      })),
      { source: "/prenotazioni/:path*", headers: [
        { key: "Cache-Control", value: "private, no-store" },
        { key: "Referrer-Policy", value: "strict-origin" },
        { key: "X-Robots-Tag", value: "noindex, nofollow" },
      ] },
      // The service worker must always be revalidated so updates reach visitors.
      { source: "/sw.js", headers: [{ key: "Cache-Control", value: "no-cache, no-store, must-revalidate" }] },
      // The old app's worker URL now serves a kill switch: it must never be cached either.
      { source: "/service-worker.js", headers: [{ key: "Cache-Control", value: "no-cache, no-store, must-revalidate" }] },
    ];
  },
  async redirects() {
    // Old backoffice URLs keep working.
    return [
      { source: "/backoffice", destination: "/admin", permanent: true },
      { source: "/backoffice/:path*", destination: "/admin/:path*", permanent: true },
    ];
  },
};

export default nextConfig;
