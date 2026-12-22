#!/usr/bin/env node
/**
 * Safe database migrations.
 *
 *   npm run db:migrate              dry run: applies pending migrations, then rolls back
 *   npm run db:migrate -- --apply   backup to ~/LAST_TAOLEIA_backups, then apply for real
 *   npm run db:migrate -- --backup-only   just the verified backup
 *
 * Reads DATABASE_URL from the environment (npm script loads .env.local).
 * Applies db/migrations/*.sql in name order, each in its own transaction,
 * and records them in `schema_migrations`, so each runs exactly once.
 * Before applying, it takes a full, read-only, consistent JSON backup and
 * verifies row counts are unchanged after each migration.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import zlib from "node:zlib";
import pg from "pg";

const apply = process.argv.includes("--apply");
// Only the verified, read-only backup: no migration is applied or tried.
const backupOnly = process.argv.includes("--backup-only");
// Configuration tables a migration may seed with default rows. Everything else is data.
const SEEDABLE = new Set(["app_settings", "schema_migrations"]);
const url = process.env.DATABASE_URL;
if (!url) {
  console.error("DATABASE_URL is not set (put it in .env.local).");
  process.exit(1);
}
const local = /@(localhost|127\.0\.0\.1)(:\d+)?\//.test(url);
const client = new pg.Client({
  connectionString: url.replace(/sslmode=require/, "sslmode=no-verify"),
  ssl: local ? false : { rejectUnauthorized: false },
});

const dir = path.resolve(import.meta.dirname, "../db/migrations");
const files = fs.readdirSync(dir).filter((f) => /^\d+_.+\.sql$/.test(f)).sort();

await client.connect();
const host = new URL(url).hostname;
console.log(`${backupOnly ? "BACKUP" : apply ? "APPLY" : "DRY RUN"} on ${host}`);

// A dry run must not change anything, not even create the bookkeeping table.
if (apply) {
  await client.query(`CREATE TABLE IF NOT EXISTS schema_migrations (name TEXT PRIMARY KEY, applied_at TIMESTAMPTZ DEFAULT now())`);
}
const hasLedger = (await client.query(`SELECT to_regclass('public.schema_migrations') AS t`)).rows[0].t !== null;
const done = new Set(hasLedger ? (await client.query(`SELECT name FROM schema_migrations`)).rows.map((r) => r.name) : []);
const pending = files.filter((f) => !done.has(f));
if (pending.length === 0 && !backupOnly) {
  console.log("Nothing to do: all migrations are applied.");
  await client.end();
  process.exit(0);
}
console.log("Pending:", pending.join(", "));

const tables = async () =>
  (await client.query(`SELECT table_name FROM information_schema.tables WHERE table_schema='public' AND table_type='BASE TABLE' ORDER BY 1`)).rows.map((r) => r.table_name);
const counts = async () => {
  const out = {};
  for (const t of await tables()) out[t] = Number((await client.query(`SELECT count(*) AS n FROM "${t}"`)).rows[0].n);
  return out;
};

if (apply || backupOnly) {
  await client.query("BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY");
  const backup = { created_at: new Date().toISOString(), host, tables: {} };
  for (const t of await tables()) {
    const columns = (await client.query(`SELECT column_name, data_type, is_nullable, column_default FROM information_schema.columns WHERE table_schema='public' AND table_name=$1 ORDER BY ordinal_position`, [t])).rows;
    backup.tables[t] = { columns, rows: (await client.query(`SELECT * FROM "${t}"`)).rows };
  }
  await client.query("ROLLBACK");
  const backupDir = path.join(os.homedir(), "LAST_TAOLEIA_backups");
  fs.mkdirSync(backupDir, { recursive: true, mode: 0o700 });
  const file = path.join(backupDir, `taoleia-${host.split(".")[0]}-${new Date().toISOString().replace(/[:.]/g, "-")}.json.gz`);
  fs.writeFileSync(file, zlib.gzipSync(JSON.stringify(backup)), { mode: 0o600 });
  const check = JSON.parse(zlib.gunzipSync(fs.readFileSync(file)));
  const rows = Object.values(check.tables).reduce((n, t) => n + t.rows.length, 0);
  console.log(`Backup verified: ${file} (${Object.keys(check.tables).length} tables, ${rows} rows)`);
  if (backupOnly) {
    await client.end();
    process.exit(0);
  }
}

// A dry run plays every pending migration in order inside ONE transaction (later
// migrations depend on earlier ones), then rolls everything back.
if (!apply) await client.query("BEGIN ISOLATION LEVEL REPEATABLE READ");
for (const name of pending) {
  // Migration files carry their own BEGIN/COMMIT; we wrap them in ours instead.
  const sql = fs.readFileSync(path.join(dir, name), "utf8").replace(/^\s*BEGIN;\s*$/gim, "").replace(/^\s*COMMIT;\s*$/gim, "");
  // Snapshot isolation: counts see only this migration's changes, not live visitors writing meanwhile.
  if (apply) await client.query("BEGIN ISOLATION LEVEL REPEATABLE READ");
  const before = await counts();
  try {
    await client.query(sql);
    const after = await counts();
    // No table may ever lose rows. Data tables must not change at all; only configuration
    // tables may gain rows (a migration seeding default settings).
    const lost = Object.keys(before).filter((t) => (after[t] ?? 0) < before[t]);
    if (lost.length) throw new Error(`rows deleted in: ${lost.join(", ")}`);
    const changed = Object.keys(before).filter((t) => before[t] !== after[t] && !SEEDABLE.has(t));
    if (changed.length) throw new Error(`row counts changed in: ${changed.join(", ")}`);
    if (apply) {
      await client.query(`INSERT INTO schema_migrations (name) VALUES ($1)`, [name]);
      await client.query("COMMIT");
      console.log(`✓ ${name} applied`);
    } else {
      console.log(`✓ ${name} would apply cleanly`);
    }
  } catch (err) {
    await client.query("ROLLBACK");
    console.error(`✗ ${name} failed, nothing saved: ${err.message}`);
    process.exitCode = 1;
    break;
  }
}
if (!apply && !process.exitCode) {
  await client.query("ROLLBACK");
  console.log("Dry run: everything rolled back, the database is unchanged.");
}
await client.end();
