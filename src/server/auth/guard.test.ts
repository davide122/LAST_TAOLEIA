import { beforeEach, describe, expect, it, vi } from "vitest";
import { requireAdminAction, requireAdminApi, requireAdminPage } from "./guard";

const { token, queryOne } = vi.hoisted(() => ({ token: vi.fn(), queryOne: vi.fn() }));

vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => ({ value: "test-token" }) }) }));
vi.mock("next/navigation", () => ({ redirect: (href: string) => { throw new Error(href); } }));
vi.mock("./session", () => ({ SESSION_COOKIE: "test", verifySessionToken: token }));
vi.mock("../db", () => ({ queryOne }));

beforeEach(() => {
  token.mockReset().mockResolvedValue({ userId: 7, email: "vecchia@example.com" });
  queryOne.mockReset();
});

describe("backoffice authorization", () => {
  it("allows content work for an editor and denies admin-only actions, pages and endpoints", async () => {
    queryOne.mockResolvedValue({ role: "editor", email: "redazione@example.com" });
    await expect(requireAdminAction()).resolves.toMatchObject({ role: "editor", email: "redazione@example.com" });
    await expect(requireAdminPage()).resolves.toMatchObject({ role: "editor" });
    await expect(requireAdminAction("admin")).rejects.toThrow("Permessi insufficienti.");
    await expect(requireAdminPage("admin")).rejects.toThrow("/admin");
    expect(await requireAdminApi("admin")).toHaveProperty("status", 403);
  });

  it("checks the live account on each request", async () => {
    queryOne.mockResolvedValue({ role: "admin", email: "admin@example.com" });
    await expect(requireAdminAction("admin")).resolves.toMatchObject({ userId: 7, role: "admin" });
    queryOne.mockResolvedValue(null);
    await expect(requireAdminPage()).rejects.toThrow("/admin/login");
    expect(await requireAdminApi()).toHaveProperty("status", 401);
  });

  it("rejects invalid roles and missing sessions", async () => {
    queryOne.mockResolvedValue({ role: "owner", email: "test@example.com" });
    await expect(requireAdminAction()).rejects.toThrow("Accesso richiesto.");
    queryOne.mockClear();
    token.mockResolvedValue(null);
    await expect(requireAdminAction()).rejects.toThrow("Accesso richiesto.");
    expect(queryOne).not.toHaveBeenCalled();
  });
});
