import { afterEach, describe, expect, it, vi } from "vitest";
import { PRODUCTION_URL, siteUrl } from "./site";

afterEach(() => vi.unstubAllEnvs());

describe("siteUrl", () => {
  it("uses the configured address, without trailing slash", () => {
    vi.stubEnv("NEXT_PUBLIC_BASE_URL", "https://taoleia.test/");
    expect(siteUrl()).toBe("https://taoleia.test");
  });
  it("never publishes localhost from production", () => {
    vi.stubEnv("NEXT_PUBLIC_BASE_URL", "http://localhost:3000");
    vi.stubEnv("VERCEL_ENV", "production");
    expect(siteUrl()).toBe(PRODUCTION_URL);
  });
  it("keeps localhost for local development", () => {
    vi.stubEnv("NEXT_PUBLIC_BASE_URL", "http://localhost:3000");
    vi.stubEnv("VERCEL_ENV", "");
    vi.stubEnv("NEXT_PUBLIC_VERCEL_ENV", "");
    expect(siteUrl()).toBe("http://localhost:3000");
  });
  it("falls back to production when unset", () => {
    vi.stubEnv("NEXT_PUBLIC_BASE_URL", "");
    expect(siteUrl()).toBe(PRODUCTION_URL);
  });
});
