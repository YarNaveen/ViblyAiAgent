import fs from "node:fs";
import crypto from "node:crypto";
import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import { DATA_DIR, DB_PATH, MEDIA_DIR } from "./config";

/** SQLite via Node's built-in driver: no database server needed. */
const SCHEMA = `
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY, email TEXT UNIQUE NOT NULL, name TEXT NOT NULL, password_hash TEXT NOT NULL, created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS leads (
  id TEXT PRIMARY KEY, created_by TEXT NOT NULL, search TEXT NOT NULL DEFAULT '', place_id TEXT, name TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT '', industry TEXT NOT NULL DEFAULT 'general', address TEXT NOT NULL DEFAULT '', area TEXT NOT NULL DEFAULT '',
  phone TEXT NOT NULL DEFAULT '', email TEXT NOT NULL DEFAULT '', website TEXT NOT NULL DEFAULT '', maps_url TEXT NOT NULL DEFAULT '',
  rating REAL, reviews INTEGER, socials TEXT NOT NULL DEFAULT '{}', gaps TEXT NOT NULL DEFAULT '[]', score INTEGER NOT NULL DEFAULT 0,
  pitch TEXT NOT NULL DEFAULT '{}', status TEXT NOT NULL DEFAULT 'new', token TEXT NOT NULL, demo INTEGER NOT NULL DEFAULT 0, business_id TEXT,
  notes TEXT NOT NULL DEFAULT '', last_contact_at TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS lead_messages (
  id TEXT PRIMARY KEY, lead_id TEXT NOT NULL, direction TEXT NOT NULL, channel TEXT NOT NULL DEFAULT 'email',
  subject TEXT NOT NULL DEFAULT '', body TEXT NOT NULL, status TEXT NOT NULL, intent TEXT, needs_human INTEGER NOT NULL DEFAULT 0,
  author TEXT NOT NULL DEFAULT 'ai', external_id TEXT, error TEXT, created_at TEXT NOT NULL, sent_at TEXT
);
CREATE TABLE IF NOT EXISTS outreach_suppressions (email TEXT PRIMARY KEY, reason TEXT NOT NULL, created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS vendor_details (
  id TEXT PRIMARY KEY, lead_id TEXT NOT NULL UNIQUE, data TEXT NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS demo_media (
  id TEXT PRIMARY KEY, title TEXT NOT NULL, industry TEXT NOT NULL DEFAULT 'general', kind TEXT NOT NULL, path TEXT NOT NULL,
  mime TEXT NOT NULL, size INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS audit_logs (
  id TEXT PRIMARY KEY, user_id TEXT, actor TEXT NOT NULL, action TEXT NOT NULL, target TEXT, data TEXT NOT NULL DEFAULT '{}', created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS discovery_jobs (
  id TEXT PRIMARY KEY, created_by TEXT NOT NULL, name TEXT NOT NULL, country TEXT NOT NULL DEFAULT '', state TEXT NOT NULL DEFAULT '',
  city TEXT NOT NULL DEFAULT '', categories TEXT NOT NULL DEFAULT '[]', keywords TEXT NOT NULL DEFAULT '', filters TEXT NOT NULL DEFAULT '{}',
  per_category INTEGER NOT NULL DEFAULT 20, status TEXT NOT NULL DEFAULT 'draft', cursor TEXT NOT NULL DEFAULT '{}',
  found INTEGER NOT NULL DEFAULT 0, added INTEGER NOT NULL DEFAULT 0, skipped INTEGER NOT NULL DEFAULT 0, filtered INTEGER NOT NULL DEFAULT 0,
  error TEXT, created_at TEXT NOT NULL, started_at TEXT, finished_at TEXT, updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS research_reports (
  id TEXT PRIMARY KEY, lead_id TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'queued', report TEXT NOT NULL DEFAULT '{}',
  sources TEXT NOT NULL DEFAULT '[]', engine TEXT NOT NULL DEFAULT '', error TEXT, requested_by TEXT, created_at TEXT NOT NULL, finished_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_research_lead ON research_reports(lead_id, created_at);
CREATE UNIQUE INDEX IF NOT EXISTS idx_leads_place ON leads(place_id);
CREATE UNIQUE INDEX IF NOT EXISTS idx_leads_token ON leads(token);
CREATE INDEX IF NOT EXISTS idx_leads_status ON leads(status, updated_at);
CREATE INDEX IF NOT EXISTS idx_lead_messages ON lead_messages(lead_id, created_at);
`;

type Row = Record<string, unknown>;
const g = globalThis as unknown as { __outreachDb?: DatabaseSync };

/** Columns added after the first release; applied to existing databases on start-up. */
const ADDED_COLUMNS: [string, string][] = [
  ["leads", "job_id TEXT"], ["leads", "source TEXT NOT NULL DEFAULT 'manual'"], ["leads", "source_ref TEXT NOT NULL DEFAULT ''"],
  ["leads", "country TEXT NOT NULL DEFAULT ''"], ["leads", "state TEXT NOT NULL DEFAULT ''"], ["leads", "city TEXT NOT NULL DEFAULT ''"],
  ["leads", "description TEXT NOT NULL DEFAULT ''"], ["leads", "research_status TEXT NOT NULL DEFAULT 'none'"], ["leads", "discovered_at TEXT"],
];
function migrate(d: DatabaseSync) {
  for (const [table, col] of ADDED_COLUMNS) {
    const name = col.split(" ")[0];
    const cols = d.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[];
    if (!cols.some((c) => c.name === name)) d.exec(`ALTER TABLE ${table} ADD COLUMN ${col}`);
  }
  d.exec("CREATE INDEX IF NOT EXISTS idx_leads_job ON leads(job_id)");
}

export function db(): DatabaseSync {
  if (!g.__outreachDb) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.mkdirSync(MEDIA_DIR, { recursive: true });
    const d = new DatabaseSync(DB_PATH);
    d.exec("PRAGMA journal_mode = WAL;");
    d.exec(SCHEMA);
    migrate(d);
    g.__outreachDb = d;
  }
  return g.__outreachDb;
}

export const all = <T = Row>(sql: string, ...p: SQLInputValue[]) => db().prepare(sql).all(...p) as T[];
export const get = <T = Row>(sql: string, ...p: SQLInputValue[]) => db().prepare(sql).get(...p) as T | undefined;
export const run = (sql: string, ...p: SQLInputValue[]) => db().prepare(sql).run(...p);

export const uid = (prefix = "") => prefix + crypto.randomUUID().replace(/-/g, "").slice(0, 20);
export const now = () => new Date().toISOString();

function encode(v: unknown): SQLInputValue {
  if (v === undefined || v === null) return null;
  if (typeof v === "boolean") return v ? 1 : 0;
  if (typeof v === "object") return JSON.stringify(v);
  return v as SQLInputValue;
}
export function insert(table: string, data: Record<string, unknown>) {
  const keys = Object.keys(data);
  run(`INSERT INTO ${table} (${keys.join(",")}) VALUES (${keys.map(() => "?").join(",")})`, ...keys.map((k) => encode(data[k])));
}
export function update(table: string, id: string, data: Record<string, unknown>) {
  const keys = Object.keys(data);
  if (keys.length) run(`UPDATE ${table} SET ${keys.map((k) => `${k} = ?`).join(", ")} WHERE id = ?`, ...keys.map((k) => encode(data[k])), id);
}
export function parseJson<T>(s: unknown, fallback: T): T {
  if (typeof s !== "string" || !s) return fallback;
  try { return JSON.parse(s) as T; } catch { return fallback; }
}
export function audit(actor: "user" | "agent" | "admin" | "system", action: string, userId: string | null, target?: string, data?: unknown) {
  insert("audit_logs", { id: uid("al_"), user_id: userId, actor, action, target: target ?? null, data: data ?? {}, created_at: now() });
}
