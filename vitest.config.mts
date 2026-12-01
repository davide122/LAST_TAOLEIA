import { defineConfig } from "vitest/config";
import path from "node:path";

export default defineConfig({
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "src"),
      "server-only": path.resolve(import.meta.dirname, "test/server-only-stub.ts"),
    },
  },
  test: {
    include: ["src/**/*.test.ts"],
    setupFiles: ["test/setup.ts"],
    // Keep the in-memory Postgres instances from competing for resources.
    fileParallelism: false,
    // bcrypt at production cost (12) is slow on purpose; tests hashing several passwords need headroom.
    testTimeout: 20_000,
  },
});
