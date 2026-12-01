import type { NextConfig } from "next";
import { PHASE_PRODUCTION_BUILD } from "next/constants";

const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Permissions-Policy", value: "camera=(), geolocation=(self), microphone=(self)" },
];

const nextConfig: NextConfig = {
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
      // The service worker must always be revalidated so updates reach visitors.
      { source: "/sw.js", headers: [{ key: "Cache-Control", value: "no-cache, no-store, must-revalidate" }] },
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

export default function config(phase: string): NextConfig {
  if (phase === PHASE_PRODUCTION_BUILD && process.env.CODEX_SANDBOX === "seatbelt") {
    // The local sandbox blocks the loopback socket used by Tailwind's loader process.
    return { ...nextConfig, experimental: { turbopackPluginRuntimeStrategy: "forceWorkerThreads" } };
  }
  return nextConfig;
}
