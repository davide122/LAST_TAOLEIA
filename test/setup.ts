import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { pg_trgm } from "@electric-sql/pglite/contrib/pg_trgm";
import { afterAll, vi } from "vitest";

const root = path.resolve(import.meta.dirname, "..");
let database: Promise<PGlite> | undefined;
let queue = Promise.resolve();

async function seedDatabase() {
  const db = await PGlite.create({ extensions: { pg_trgm } });
  try {
    await db.exec(await readFile(path.join(root, "test/fixtures/legacy-schema.sql"), "utf8"));
    // Every migration in the folder, in name order (as `npm run db:migrate` applies them), each twice
    // to prove it is idempotent. The sponsorship seed stands for payments that already exist in
    // production before 005 (staff review), so it is loaded between 004 and 005: 005 must treat
    // them as already verified.
    const files = (await readdir(path.join(root, "db/migrations"))).filter((f) => /^\d+_.+\.sql$/.test(f)).sort();
    const apply = async (file: string) => {
      const sql = await readFile(path.join(root, "db/migrations", file), "utf8");
      await db.exec(sql);
      await db.exec(sql);
    };
    for (const file of files.filter((f) => f < "005")) await apply(file);
    await db.exec(await readFile(path.join(root, "test/fixtures/sponsorship-seed.sql"), "utf8"));
    for (const file of files.filter((f) => f >= "005")) await apply(file);
    return db;
  } catch (error) {
    await db.close();
    throw error;
  }
}

// PGlite has one connection. Reserve it for the duration of a pg transaction.
class TestPool {
  async connect() {
    database ??= seedDatabase();
    const db = await database;
    const previous = queue;
    let release!: () => void;
    queue = new Promise<void>((resolve) => { release = resolve; });
    await previous;
    return { query: db.query.bind(db), release };
  }

  async query(sql: string, values: unknown[] = []) {
    const client = await this.connect();
    try {
      return await client.query(sql, values);
    } finally {
      client.release();
    }
  }
}

vi.mock("pg", () => ({ Pool: TestPool }));

// The application still validates its connection string. The pg mock never opens a socket.
process.env.DATABASE_URL = "postgres://test@localhost/taoleia_test";

afterAll(async () => {
  await (await database)?.close();
});
