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
    const url = databaseUrl();
    const isLocal = /@(localhost|127\.0\.0\.1)(:\d+)?\//.test(url);
    globalForDb.taoleiaPool = new Pool({
      connectionString: url,
      // Neon requires TLS; a local development database usually has none.
      ssl: isLocal ? false : { rejectUnauthorized: false },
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

export type Tx = { query: <T extends QueryResultRow>(text: string, params?: unknown[]) => Promise<T[]> };

/** Runs `fn` in a transaction: everything is committed together or rolled back together. */
export async function transaction<R>(fn: (tx: Tx) => Promise<R>): Promise<R> {
  const client = await pool().connect();
  try {
    await client.query("BEGIN");
    const tx: Tx = {
      query: async <T extends QueryResultRow>(text: string, params: unknown[] = []) =>
        (await client.query<T>(text, params)).rows,
    };
    const result = await fn(tx);
    await client.query("COMMIT");
    return result;
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}
