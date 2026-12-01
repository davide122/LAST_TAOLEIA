#!/usr/bin/env node
/**
 * Creates or updates the real backoffice accounts from .env.local:
 *
 *   SEED_ADMIN_EMAIL / SEED_ADMIN_PASSWORD   role "admin"  (everything)
 *   SEED_STAFF_EMAIL / SEED_STAFF_PASSWORD   role "editor" (content only: no payments, users, audit, deletes)
 *
 *   npm run users:seed                 create or update the two accounts
 *   npm run users:seed -- --prune      also delete every other backoffice account
 *
 * Passwords are stored as bcrypt hashes (cost 12), never in clear.
 * Requires migration 003 (the `role` column).
 */
import pg from "pg";
import bcrypt from "bcryptjs";

const prune = process.argv.includes("--prune");
const url = process.env.DATABASE_URL;
const accounts = [
  { email: process.env.SEED_ADMIN_EMAIL, password: process.env.SEED_ADMIN_PASSWORD, role: "admin", name: process.env.SEED_ADMIN_NAME ?? "Amministratore" },
  { email: process.env.SEED_STAFF_EMAIL, password: process.env.SEED_STAFF_PASSWORD, role: "editor", name: process.env.SEED_STAFF_NAME ?? "Staff" },
];

if (!url) throw new Error("DATABASE_URL is not set");
for (const a of accounts) {
  if (!a.email || !a.password) throw new Error(`Missing SEED_${a.role === "admin" ? "ADMIN" : "STAFF"}_EMAIL or _PASSWORD`);
  if (a.password.length < 12 || !/[a-z]/i.test(a.password) || !/\d/.test(a.password)) {
    throw new Error(`Password for ${a.email} is too weak: at least 12 characters with letters and digits`);
  }
  a.email = a.email.trim().toLowerCase();
}

const local = /@(localhost|127\.0\.0\.1)(:\d+)?\//.test(url);
const client = new pg.Client({
  connectionString: url.replace(/sslmode=require/, "sslmode=no-verify"),
  ssl: local ? false : { rejectUnauthorized: false },
});
await client.connect();
console.log(`Accounts on ${new URL(url).hostname}${prune ? " (with prune)" : ""}`);

await client.query("BEGIN");
try {
  for (const a of accounts) {
    const hash = await bcrypt.hash(a.password, 12);
    const existing = await client.query(`SELECT id FROM users WHERE lower(email) = $1`, [a.email]);
    if (existing.rowCount) {
      await client.query(`UPDATE users SET password = $2, role = $3 WHERE id = $1`, [existing.rows[0].id, hash, a.role]);
      console.log(`  updated  ${a.email} (${a.role})`);
    } else {
      await client.query(`INSERT INTO users (name, email, password, role) VALUES ($1, $2, $3, $4)`, [a.name, a.email, hash, a.role]);
      console.log(`  created  ${a.email} (${a.role})`);
    }
  }
  if (prune) {
    const keep = accounts.map((a) => a.email);
    const removed = await client.query(`DELETE FROM users WHERE lower(email) <> ALL($1) RETURNING email`, [keep]);
    for (const r of removed.rows) console.log(`  removed  ${r.email}`);
  }
  await client.query("COMMIT");
} catch (err) {
  await client.query("ROLLBACK");
  console.error("Nothing changed:", err.message);
  process.exitCode = 1;
}
await client.end();
