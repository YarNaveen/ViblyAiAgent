/**
 * One-time copy of the local SQLite database (data/outreach.db) into Postgres (Supabase).
 *
 *   1. Put DATABASE_URL in .env.local and start the app once (it creates the tables).
 *   2. node scripts/migrate-sqlite-to-postgres.mjs            -> dry run: shows row counts only
 *      node scripts/migrate-sqlite-to-postgres.mjs --apply    -> copies the rows
 *
 * Safe to re-run: rows that already exist (same primary key) are skipped, never overwritten.
 * Only columns that exist in both databases are copied. Never prints the connection string.
 */
import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import postgres from "postgres";

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1")), "..");
const apply = process.argv.includes("--apply");

function envFromFile() {
  const f = path.join(root, ".env.local");
  if (!fs.existsSync(f)) return {};
  const out = {};
  for (const line of fs.readFileSync(f, "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m) out[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
  return out;
}
const url = process.env.DATABASE_URL || envFromFile().DATABASE_URL;
if (!url) { console.error("DATABASE_URL is not set (in the environment or .env.local)."); process.exit(1); }
const dbFile = path.join(process.env.DATA_DIR || path.join(root, "data"), "outreach.db");
if (!fs.existsSync(dbFile)) { console.error(`No local database at ${dbFile}. Nothing to copy.`); process.exit(0); }

const lite = new DatabaseSync(dbFile, { readOnly: true });
const pg = postgres(url, { ssl: /localhost|127\.0\.0\.1/.test(url) ? false : "require", prepare: false, max: 2, onnotice: () => {} });

// Parents first so later rows can refer to them.
const ORDER = ["users", "discovery_jobs", "leads", "lead_messages", "research_reports", "vendor_details", "outreach_suppressions", "demo_media", "audit_logs"];
const SKIP = new Set(["rate_limits", "agent_runs"]);

try {
  const liteTables = lite.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'").all().map((r) => r.name);
  const tables = [...ORDER.filter((t) => liteTables.includes(t)), ...liteTables.filter((t) => !ORDER.includes(t) && !SKIP.has(t))];
  let total = 0;
  for (const table of tables) {
    const pgCols = (await pg`SELECT column_name FROM information_schema.columns WHERE table_schema = 'public' AND table_name = ${table}`).map((r) => r.column_name);
    if (!pgCols.length) { console.log(`- ${table}: not in Postgres yet (start the app once), skipped`); continue; }
    const liteCols = lite.prepare(`PRAGMA table_info("${table}")`).all().map((r) => r.name);
    const cols = liteCols.filter((c) => pgCols.includes(c));
    const pk = lite.prepare(`PRAGMA table_info("${table}")`).all().filter((r) => r.pk > 0).map((r) => r.name);
    const rows = lite.prepare(`SELECT ${cols.map((c) => `"${c}"`).join(", ")} FROM "${table}"`).all();
    if (!apply) { console.log(`- ${table}: ${rows.length} rows to copy`); continue; }
    let added = 0;
    for (let i = 0; i < rows.length; i += 200) {
      const batch = rows.slice(i, i + 200).map((r) => Object.fromEntries(cols.map((c) => [c, r[c] ?? null])));
      const res = pk.length
        ? await pg`INSERT INTO ${pg(table)} ${pg(batch, cols)} ON CONFLICT (${pg(pk)}) DO NOTHING`
        : await pg`INSERT INTO ${pg(table)} ${pg(batch, cols)} ON CONFLICT DO NOTHING`;
      added += res.count;
    }
    total += added;
    console.log(`- ${table}: ${added} of ${rows.length} rows added (${rows.length - added} already there)`);
  }
  console.log(apply ? `Done. ${total} rows copied.` : "Dry run only. Re-run with --apply to copy.");
} catch (e) {
  // Postgres errors can echo the host; keep the message short and never print the URL.
  console.error("Migration failed:", (e && e.message ? e.message : String(e)).replace(/postgres(ql)?:\/\/\S+/g, "postgres://***"));
  process.exitCode = 1;
} finally {
  await pg.end({ timeout: 5 });
  lite.close();
}
