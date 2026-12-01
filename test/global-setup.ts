import fs from "node:fs";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { pg_trgm } from "@electric-sql/pglite/contrib/pg_trgm";
import { PGLiteSocketServer } from "@electric-sql/pglite-socket";

/**
 * Boots an in-memory Postgres (PGlite) shaped like production: the legacy
 * schema and seed first, then each migration applied twice to prove it is
 * idempotent. Integration tests reach it through TEST_DATABASE_URL.
 */
export default async function setup() {
  if (process.env.TEST_DATABASE_URL) return; // an external test database was provided

  const db = await PGlite.create({ extensions: { pg_trgm } });
  const root = path.resolve(__dirname, "..");
  await db.exec(fs.readFileSync(path.join(root, "test/fixtures/legacy-schema.sql"), "utf8"));
  for (const file of ["001_baseline.sql", "002_sponsorship.sql", "003_backoffice.sql"]) {
    const migration = fs.readFileSync(path.join(root, "db/migrations", file), "utf8");
    await db.exec(migration);
    await db.exec(migration);
  }
  await db.exec(fs.readFileSync(path.join(root, "test/fixtures/sponsorship-seed.sql"), "utf8"));

  const port = 54_000 + Math.floor(Math.random() * 1000);
  const server = new PGLiteSocketServer({ db, port, host: "127.0.0.1", maxConnections: 20 });
  await server.start();
  process.env.TEST_DATABASE_URL = `postgres://postgres@127.0.0.1:${port}/postgres`;

  return async () => {
    await server.stop();
    await db.close();
  };
}
