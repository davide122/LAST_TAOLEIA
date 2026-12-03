#!/usr/bin/env node
// Usage: node --env-file-if-exists=.env.local scripts/import-outreach.mjs contacts.xlsx
// Also accepts a UTF-8 CSV with the same headers. Needs Python 3 (standard library only).
// Pass --dry-run to parse and validate the file without connecting to a database.
import { execFileSync } from "node:child_process";
import { extname } from "node:path";
import { pathToFileURL } from "node:url";
import pg from "pg";
import { z } from "zod";

const readSpreadsheet = String.raw`
import csv
import json
import posixpath
import re
import sys
from xml.etree import ElementTree as ET
from zipfile import ZipFile

file = sys.argv[1]

def read_xlsx():
    with ZipFile(file) as workbook:
        sheets = ET.fromstring(workbook.read("xl/workbook.xml"))
        sheet = next((s for s in sheets.findall(".//{*}sheet") if s.get("name") == "Da contattare"), None)
        if sheet is None:
            raise SystemExit('Foglio "Da contattare" non trovato.')
        relation_id = next(v for k, v in sheet.attrib.items() if k.endswith("}id"))
        relations = ET.fromstring(workbook.read("xl/_rels/workbook.xml.rels"))
        target = next(r.get("Target") for r in relations if r.get("Id") == relation_id)
        sheet_path = target.lstrip("/") if target.startswith("/") else posixpath.normpath(posixpath.join("xl", target))

        def text(element):
            return "".join(node.text or "" for node in element.findall(".//{*}t"))

        shared = []
        if "xl/sharedStrings.xml" in workbook.namelist():
            shared = [text(item) for item in ET.fromstring(workbook.read("xl/sharedStrings.xml"))]
        rows = []
        for row in ET.fromstring(workbook.read(sheet_path)).findall(".//{*}sheetData/{*}row"):
            cells = {}
            for cell in row.findall("{*}c"):
                column = re.match(r"[A-Z]+", cell.get("r", "")).group()
                kind = cell.get("t")
                value = cell.findtext("{*}v") or ""
                cells[column] = shared[int(value)] if kind == "s" and value else text(cell) if kind == "inlineStr" else value
            rows.append(cells)
        headers = next((row for row in rows if "Attività" in row.values()), {})
        if not headers:
            raise SystemExit('Colonna "Attività" non trovata.')
        return [{label: row.get(column, "") for column, label in headers.items()} for row in rows[rows.index(headers) + 1:]]

if file.lower().endswith(".csv"):
    with open(file, encoding="utf-8-sig", newline="") as stream:
        header = stream.readline()
        stream.seek(0)
        delimiter = csv.Sniffer().sniff(header, delimiters=",;\t").delimiter
        rows = list(csv.DictReader(stream, delimiter=delimiter))
else:
    rows = read_xlsx()
print(json.dumps(rows, ensure_ascii=False))
`;

const previousStatus = new Map([
  ["sent", "sent"], ["contattata", "sent"], ["contattato", "sent"], ["inviata", "sent"],
  ["replied", "replied"], ["ha risposto", "replied"], ["interested", "interested"], ["interessata", "interested"],
  ["declined", "declined"], ["ha declinato", "declined"], ["non interessata", "declined"],
  ["unsubscribed", "unsubscribed"], ["disiscritta", "unsubscribed"], ["da non contattare", "unsubscribed"],
  ["bounced", "bounced"], ["email rifiutata", "bounced"],
]);

function readContacts(file) {
  const rows = JSON.parse(execFileSync("python3", ["-c", readSpreadsheet, file], { encoding: "utf8", maxBuffer: 8 * 1024 * 1024 }));
  return rows.flatMap((row) => {
    const field = (name) => row[name]?.trim() || null;
    const name = field("Attività");
    if (!name) return [];
    const channel = [field("Telefono / email"), field("Email"), field("Telefono")].filter(Boolean).join(" ");
    const email = channel.match(/[\w.!#$%&'*+/=?^_`{|}~-]+@[\w.-]+\.[a-z]{2,}/i)?.[0].toLowerCase();
    const phone = channel.replace(/\S*@\S*/g, "").match(/\+?\d[\d ().-]{5,}\d/)?.[0] ?? null;
    const status = field("Stato");
    const contactDate = field("Data contatto");
    const priority = field("Priorità");
    const note = field("Note");
    const notes = [
      note, priority && `Priorità nel foglio: ${priority}`,
      status && status.toLowerCase() !== "da contattare" && `Stato nel foglio: ${status}`,
      contactDate && `Data contatto nel foglio: ${contactDate}`,
    ].filter(Boolean).join("\n") || null;
    return [{
      name, category: field("Categoria"), zone: field("Zona"), address: field("Indirizzo"),
      reason: field("Perché serve a Taoleia"), plan: field("Piano proposto"),
      email: z.email().max(254).safeParse(email).data ?? null,
      contactName: field("Referente"), phone, website: field("Sito web"), notes,
      status: previousStatus.get(status?.toLowerCase()) ?? (contactDate ? "sent" : "new"),
    }];
  });
}

async function importContacts(client, contacts) {
  await client.query("BEGIN");
  try {
    // Keep imported opt-outs and the delivery check ordered, including shared addresses.
    await client.query("SELECT singleton FROM outreach_settings WHERE singleton FOR UPDATE");
    // Keep an address shared by multiple rows on a single contact.
    await client.query("LOCK TABLE outreach_contacts IN SHARE ROW EXCLUSIVE MODE");
    for (const contact of contacts) {
      const { name, category, zone, address, reason, plan, email, contactName, phone, website, notes, status } = contact;
      await client.query(
        `INSERT INTO outreach_contacts
           (business_name, category, zone, address, reason, plan, email, contact_name, phone, website, notes, status)
         VALUES ($1, $2, $3, $4, $5, $6, CASE WHEN NOT EXISTS (
           SELECT 1 FROM outreach_contacts WHERE email = $7 AND lower(btrim(business_name)) <> lower(btrim($1))
         ) THEN $7 END, $8, $9, $10, $11, $12)
         ON CONFLICT ((lower(btrim(business_name)))) DO UPDATE SET
           category = coalesce(outreach_contacts.category, EXCLUDED.category),
           zone = coalesce(outreach_contacts.zone, EXCLUDED.zone),
           address = coalesce(outreach_contacts.address, EXCLUDED.address),
           reason = coalesce(outreach_contacts.reason, EXCLUDED.reason),
           plan = coalesce(outreach_contacts.plan, EXCLUDED.plan),
           email = CASE WHEN outreach_contacts.status = 'new' THEN coalesce(outreach_contacts.email, EXCLUDED.email) ELSE outreach_contacts.email END,
           consent_evidence = CASE WHEN outreach_contacts.status = 'new' AND outreach_contacts.email IS NULL AND EXCLUDED.email IS NOT NULL
                                   THEN NULL ELSE outreach_contacts.consent_evidence END,
           public_email = CASE WHEN outreach_contacts.status = 'new' AND outreach_contacts.email IS NULL AND EXCLUDED.email IS NOT NULL
                               THEN false ELSE outreach_contacts.public_email END,
           contact_name = coalesce(outreach_contacts.contact_name, EXCLUDED.contact_name),
           phone = coalesce(outreach_contacts.phone, EXCLUDED.phone),
           website = coalesce(outreach_contacts.website, EXCLUDED.website),
           notes = coalesce(outreach_contacts.notes, EXCLUDED.notes)
         WHERE (outreach_contacts.category IS NULL AND EXCLUDED.category IS NOT NULL)
            OR (outreach_contacts.zone IS NULL AND EXCLUDED.zone IS NOT NULL)
            OR (outreach_contacts.address IS NULL AND EXCLUDED.address IS NOT NULL)
            OR (outreach_contacts.reason IS NULL AND EXCLUDED.reason IS NOT NULL)
            OR (outreach_contacts.plan IS NULL AND EXCLUDED.plan IS NOT NULL)
            OR (outreach_contacts.status = 'new' AND outreach_contacts.email IS NULL AND EXCLUDED.email IS NOT NULL)
            OR (outreach_contacts.contact_name IS NULL AND EXCLUDED.contact_name IS NOT NULL)
            OR (outreach_contacts.phone IS NULL AND EXCLUDED.phone IS NOT NULL)
            OR (outreach_contacts.website IS NULL AND EXCLUDED.website IS NOT NULL)
            OR (outreach_contacts.notes IS NULL AND EXCLUDED.notes IS NOT NULL)`,
        [name, category, zone, address, reason, plan, email, contactName, phone, website, notes, status],
      );
      const suppression = status === "unsubscribed" ? "unsubscribe" : status === "bounced" ? "bounce" : null;
      if (suppression) {
        await client.query(
          `UPDATE outreach_contacts SET status = $2 WHERE lower(btrim(business_name)) = lower(btrim($1))
             AND status NOT IN ('unsubscribed', 'bounced')`, [name, status],
        );
        await client.query(
          `INSERT INTO outreach_suppressions (email, reason)
           SELECT address, $3 FROM (
             SELECT email AS address FROM outreach_contacts WHERE lower(btrim(business_name)) = lower(btrim($1))
             UNION SELECT $2::text
           ) addresses WHERE address IS NOT NULL ON CONFLICT DO NOTHING`, [name, email, suppression],
        );
      } else if (status !== "new") {
        await client.query(
          `UPDATE outreach_contacts SET status = $2 WHERE lower(btrim(business_name)) = lower(btrim($1))
             AND status IN ('new', 'ready') AND send_claimed_at IS NULL`, [name, status],
        );
      }
    }
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2);
  const files = args.filter((arg) => arg !== "--dry-run");
  const [file] = files;
  if (files.length !== 1 || ![".xlsx", ".csv"].includes(extname(file).toLowerCase())) {
    console.error("Uso: node scripts/import-outreach.mjs <file.xlsx|file.csv> [--dry-run]");
    process.exitCode = 1;
  } else {
    try {
      const contacts = readContacts(file);
      if (!args.includes("--dry-run")) {
        const url = process.env.DATABASE_URL;
        if (!url) throw new Error("DATABASE_URL non configurata.");
        const local = /@(localhost|127\.0\.0\.1)(:\d+)?\//.test(url);
        const client = new pg.Client({
          connectionString: url.replace(/sslmode=require/, "sslmode=no-verify"),
          ssl: local ? false : { rejectUnauthorized: false },
        });
        await client.connect();
        try {
          await importContacts(client, contacts);
        } finally {
          await client.end();
        }
      }
      console.log(`${contacts.length} contatti ${args.includes("--dry-run") ? "letti" : "elaborati"}, ${contacts.filter((contact) => contact.email).length} con email.`);
    } catch (error) {
      const code = error?.code;
      console.error(code ? `Importazione non riuscita (${code}).` : "Importazione non riuscita. Controlla il file, le intestazioni e la connessione.");
      process.exitCode = 1;
    }
  }
}

export { importContacts, readContacts };
