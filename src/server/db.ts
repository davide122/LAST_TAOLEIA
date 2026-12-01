import "server-only";
import { Pool, type QueryResultRow } from "pg";
import { databaseUrl } from "./env";

/**
 * The single database client for the whole app.
 * The pool is cached on globalThis so hot reload in development does not leak connections.
 */
const globalForDb = globalThis as unknown as { taoleiaPool?: Pool };

function pool(): Pool {
  if (!globalForDb.taoleiaPool) {
    globalForDb.taoleiaPool = new Pool({
      connectionString: databaseUrl(),
      // Neon requires TLS; its certificates are not in Node's default bundle on every platform.
      ssl: { rejectUnauthorized: false },
      max: 5,
      idleTimeoutMillis: 10_000,
    });
  }
  return globalForDb.taoleiaPool;
}

/** Parameterized query. Never interpolate values into `text`. */
export async function query<T extends QueryResultRow>(text: string, params: unknown[] = []): Promise<T[]> {
  const result = await pool().query<T>(text, params);
  return result.rows;
}

export async function queryOne<T extends QueryResultRow>(text: string, params: unknown[] = []): Promise<T | null> {
  const rows = await query<T>(text, params);
  return rows[0] ?? null;
}
