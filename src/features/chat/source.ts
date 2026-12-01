"use client";

/**
 * Where this visit came from: the ?src=<slug> of a hotel QR code or a totem.
 * Read once from the URL, kept for the visit, sent with every chat request so
 * conversations can be attributed to the place that brought the visitor.
 */
const KEY = "taoleia.src";
const SLUG = /^[a-z0-9][a-z0-9-]{0,62}$/;

export function captureSource(forced?: string): void {
  if (typeof window === "undefined") return;
  const fromUrl = new URLSearchParams(window.location.search).get("src")?.toLowerCase();
  const value = forced ?? fromUrl;
  if (value && SLUG.test(value)) sessionStorage.setItem(KEY, value);
}

export function currentSource(): string | undefined {
  if (typeof window === "undefined") return undefined;
  return sessionStorage.getItem(KEY) ?? undefined;
}
