import fs from "node:fs";
import crypto from "node:crypto";
import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import postgres from "postgres";
import { DATA_DIR, DB_PATH, MEDIA_DIR } from "./config";

/**
 * Database access. Two interchangeable drivers behind one async API:
 *  - Postgres (Supabase, free plan) when DATABASE_URL is set — the production database.
 *  - SQLite (Node's built-in driver) otherwise — zero-setup local use and tests.
 * Queries are written once with `?` placeholders; the Postgres driver rewrites them to $1, $2…
 * and makes LIKE case-insensitive (ILIKE) to match SQLite. Timestamps are ISO-8601 TEXT and
 * booleans are 0/1 INTEGER in both, so rows look identical whichever driver is active.
 */

/* --------------------------------- Schema --------------------------------- */

const TABLES = `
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
CREATE TABLE IF NOT EXISTS approvals (
  id TEXT PRIMARY KEY, kind TEXT NOT NULL, title TEXT NOT NULL, payload TEXT NOT NULL DEFAULT '{}', status TEXT NOT NULL DEFAULT 'pending',
  requested_by TEXT NOT NULL, run_id TEXT, decided_by TEXT, decided_at TEXT, result TEXT, created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS cost_ledger (
  id TEXT PRIMARY KEY, provider TEXT NOT NULL, unit TEXT NOT NULL, quantity REAL NOT NULL DEFAULT 0, usd REAL NOT NULL DEFAULT 0,
  estimated INTEGER NOT NULL DEFAULT 1, ref TEXT, created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS rate_limits (bucket TEXT PRIMARY KEY, count INTEGER NOT NULL, reset_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS consents (
  id TEXT PRIMARY KEY, lead_id TEXT NOT NULL, channel TEXT NOT NULL, address TEXT NOT NULL DEFAULT '', basis TEXT NOT NULL,
  text_version TEXT NOT NULL, text TEXT NOT NULL DEFAULT '', ip TEXT, captured_at TEXT NOT NULL, withdrawn_at TEXT
);
CREATE TABLE IF NOT EXISTS contact_suppressions (
  channel TEXT NOT NULL, address TEXT NOT NULL, reason TEXT NOT NULL, created_at TEXT NOT NULL, PRIMARY KEY (channel, address)
);
CREATE TABLE IF NOT EXISTS agent_runs (
  id TEXT PRIMARY KEY, user_id TEXT NOT NULL, status TEXT NOT NULL, messages TEXT NOT NULL DEFAULT '[]', error TEXT,
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL, updated_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS email_codes (
  id TEXT PRIMARY KEY, user_id TEXT NOT NULL, code_hash TEXT NOT NULL, expires_at TEXT NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0, used_at TEXT, created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS password_tokens (
  id TEXT PRIMARY KEY, user_id TEXT NOT NULL, token_hash TEXT UNIQUE NOT NULL, purpose TEXT NOT NULL,
  expires_at TEXT NOT NULL, used_at TEXT, created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS chat_turns (
  id TEXT PRIMARY KEY, conversation_id TEXT NOT NULL, user_id TEXT NOT NULL, role TEXT NOT NULL, content TEXT NOT NULL,
  engine TEXT NOT NULL DEFAULT '', run_id TEXT, created_at TEXT NOT NULL
);
`;

/** Every table this app creates (used to switch on Row Level Security in Supabase). */
export const tableNames = () => [...TABLES.matchAll(/CREATE TABLE IF NOT EXISTS ([a-z_]+)/g)].map((m) => m[1]);

/** Columns added after the first release; applied to existing databases on start-up (idempotent). */
const ADDED_COLUMNS: [string, string][] = [
  ["leads", "job_id TEXT"], ["leads", "source TEXT NOT NULL DEFAULT 'manual'"], ["leads", "source_ref TEXT NOT NULL DEFAULT ''"],
  ["leads", "country TEXT NOT NULL DEFAULT ''"], ["leads", "state TEXT NOT NULL DEFAULT ''"], ["leads", "city TEXT NOT NULL DEFAULT ''"],
  ["leads", "description TEXT NOT NULL DEFAULT ''"], ["leads", "research_status TEXT NOT NULL DEFAULT 'none'"], ["leads", "discovered_at TEXT"],
  ["leads", "whatsapp TEXT NOT NULL DEFAULT ''"], ["leads", "followups INTEGER NOT NULL DEFAULT 0"],
  // Existing accounts become owners; new teammates get the role chosen when they are added.
  ["users", "role TEXT NOT NULL DEFAULT 'owner'"], ["users", "session_version INTEGER NOT NULL DEFAULT 0"],
  // Sign-up: "unverified" until the email code is entered, then "active" ("pending" is an older state, treated as active at sign-in).
  ["users", "status TEXT NOT NULL DEFAULT 'active'"], ["users", "email_verified_at TEXT"],
  ["lead_messages", "approved_by TEXT"], ["lead_messages", "approved_at TEXT"], ["lead_messages", "kind TEXT NOT NULL DEFAULT 'first'"],
  // Agent tasks: which provider ran them, a title, progress, and a cancel flag checked between steps.
  ["agent_runs", "provider TEXT NOT NULL DEFAULT ''"], ["agent_runs", "title TEXT NOT NULL DEFAULT ''"],
  ["agent_runs", "progress TEXT NOT NULL DEFAULT ''"], ["agent_runs", "steps INTEGER NOT NULL DEFAULT 0"],
  ["agent_runs", "cancel_requested INTEGER NOT NULL DEFAULT 0"],
  // Demo resources: what it is (video, poster, social post, website) and, for websites, the link.
  ["demo_media", "resource TEXT NOT NULL DEFAULT ''"], ["demo_media", "link TEXT NOT NULL DEFAULT ''"],
  // Where a lead's information came from, and whether its contact details were confirmed on its own website.
  ["leads", "source_url TEXT NOT NULL DEFAULT ''"], ["leads", "contact_confidence TEXT NOT NULL DEFAULT ''"], ["leads", "verified_at TEXT"],
  // Workspaces: the original team shares "main"; everyone who signs up gets a fresh, empty one of their own.
  ["users", "workspace TEXT NOT NULL DEFAULT 'main'"], ["leads", "workspace TEXT NOT NULL DEFAULT 'main'"],
  ["discovery_jobs", "workspace TEXT NOT NULL DEFAULT 'main'"],
  // Email tracking: when a sent email was first/last opened and its links clicked (see outreach/tracking.ts).
  ["lead_messages", "opened_at TEXT"], ["lead_messages", "last_opened_at TEXT"], ["lead_messages", "open_count INTEGER NOT NULL DEFAULT 0"],
  ["lead_messages", "clicked_at TEXT"], ["lead_messages", "click_count INTEGER NOT NULL DEFAULT 0"],
  // Inbox: when a person in the team saw an incoming reply (NULL = unread).
  ["lead_messages", "read_at TEXT"],
];

const INDEXES = `
CREATE INDEX IF NOT EXISTS idx_research_lead ON research_reports(lead_id, created_at);
DROP INDEX IF EXISTS idx_leads_place;
CREATE UNIQUE INDEX IF NOT EXISTS idx_leads_ws_place ON leads(workspace, place_id);
CREATE INDEX IF NOT EXISTS idx_leads_ws ON leads(workspace, status);
CREATE UNIQUE INDEX IF NOT EXISTS idx_leads_token ON leads(token);
CREATE INDEX IF NOT EXISTS idx_leads_status ON leads(status, updated_at);
CREATE INDEX IF NOT EXISTS idx_lead_messages ON lead_messages(lead_id, created_at);
CREATE INDEX IF NOT EXISTS idx_leads_job ON leads(job_id);
CREATE INDEX IF NOT EXISTS idx_approvals_status ON approvals(status, created_at);
CREATE INDEX IF NOT EXISTS idx_cost_created ON cost_ledger(created_at);
CREATE INDEX IF NOT EXISTS idx_audit_created ON audit_logs(created_at);
CREATE INDEX IF NOT EXISTS idx_chat_turns ON chat_turns(conversation_id, created_at);
CREATE INDEX IF NOT EXISTS idx_agent_runs_user ON agent_runs(user_id, updated_at);
`;

/**
 * One-time data fixes, each guarded by a row in settings so it runs once.
 * workspaces_v1: people who had signed up themselves (email verified, view-only, in the team's
 * workspace) move to their own fresh workspace and can work there (operator). Team accounts stay.
 */
const ONE_TIME = `
UPDATE users SET workspace = id, role = 'operator'
  WHERE email_verified_at IS NOT NULL AND workspace = 'main' AND role = 'viewer'
  AND NOT EXISTS (SELECT 1 FROM settings WHERE key = 'migration_workspaces_v1');
INSERT INTO settings (key, value, updated_at) SELECT 'migration_workspaces_v1', 'true', '2026-12-10'
  WHERE NOT EXISTS (SELECT 1 FROM settings WHERE key = 'migration_workspaces_v1');
`;

/* --------------------------------- Drivers -------------------------------- */

type Row = Record<string, unknown>;
export type Param = string | number | boolean | null | undefined;
type Driver = {
  kind: "postgres" | "sqlite";
  all(sql: string, p: Param[]): Promise<Row[]>;
  run(sql: string, p: Param[]): Promise<number>;
  exec(sql: string): Promise<void>;
  close(): Promise<void>;
};

const statements = (s: string) => s.split(";").map((x) => x.trim()).filter(Boolean);

function sqliteDriver(file: string): Driver {
  const d = new DatabaseSync(file);
  d.exec("PRAGMA journal_mode = WAL;");
  const v = (p: Param[]) => p.map((x) => (x === undefined ? null : typeof x === "boolean" ? (x ? 1 : 0) : x)) as SQLInputValue[];
  return {
    kind: "sqlite",
    all: async (sql, p) => d.prepare(sql).all(...v(p)) as Row[],
    run: async (sql, p) => Number(d.prepare(sql).run(...v(p)).changes),
    exec: async (sql) => d.exec(sql),
    close: async () => d.close(),
  };
}

/** `?` → `$n` outside quoted strings; LIKE → ILIKE (SQLite's LIKE is case-insensitive). */
export function toPostgres(sql: string) {
  let out = "", i = 0, quote: string | null = null;
  for (const ch of sql) {
    if (quote) { out += ch; if (ch === quote) quote = null; continue; }
    if (ch === "'" || ch === '"') { quote = ch; out += ch; continue; }
    out += ch === "?" ? `$${++i}` : ch;
  }
  return out.replace(/\bLIKE\b/g, "ILIKE");
}

function postgresDriver(url: string): Driver {
  const num = (x: string) => (x == null ? x : Number(x));
  const sql = postgres(url, {
    max: Number(process.env.DATABASE_POOL || 6), // pages run several small queries at once; Supabase's free pooler allows 15 in total (local + Render)
    // Opening a connection to a far-away database takes seconds (TLS); a query on an open one
    // ~0.2 s. Keep connections open between clicks instead of closing them after 30 s.
    idle_timeout: 600,
    connect_timeout: 20,
    ssl: /localhost|127\.0\.0\.1/.test(url) ? false : "require",
    prepare: false, // works through Supabase's poolers in both session and transaction mode
    onnotice: () => {},
    // COUNT(*) returns int8 and SUM/AVG return numeric: hand them back as JS numbers like SQLite does.
    types: {
      int8: { to: 20, from: [20], serialize: (x: number) => String(x), parse: num },
      numeric: { to: 1700, from: [1700], serialize: (x: number) => String(x), parse: num },
    },
  });
  const v = (p: Param[]) => p.map((x) => (x === undefined ? null : typeof x === "boolean" ? (x ? 1 : 0) : x)) as (string | number | null)[];
  return {
    kind: "postgres",
    all: async (q, p) => [...(await sql.unsafe(toPostgres(q), v(p)))] as Row[],
    run: async (q, p) => (await sql.unsafe(toPostgres(q), v(p))).count,
    exec: async (q) => { for (const s of statements(q)) await sql.unsafe(s); },
    close: async () => sql.end({ timeout: 5 }),
  };
}

const g = globalThis as unknown as { __viblyDb?: Promise<Driver> };

async function open(): Promise<Driver> {
  const url = process.env.DATABASE_URL?.trim();
  if (url) {
    const d = postgresDriver(url);
    await d.exec(TABLES.replace(/\bREAL\b/g, "DOUBLE PRECISION"));
    for (const [table, col] of ADDED_COLUMNS) await d.exec(`ALTER TABLE ${table} ADD COLUMN IF NOT EXISTS ${col}`);
    await d.exec(INDEXES);
    await d.exec(ONE_TIME);
    // Supabase exposes the public schema through its Data API. Row Level Security with no policies
    // closes that door; this server connects as the table owner, which RLS does not restrict.
    const names = tableNames();
    for (const t of names) await d.exec(`ALTER TABLE ${t} ENABLE ROW LEVEL SECURITY`);
    return d;
  }
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const d = sqliteDriver(DB_PATH);
  await d.exec(TABLES);
  for (const [table, col] of ADDED_COLUMNS) {
    const name = col.split(" ")[0];
    const cols = (await d.all(`PRAGMA table_info(${table})`, [])) as { name: string }[];
    if (!cols.some((c) => c.name === name)) await d.exec(`ALTER TABLE ${table} ADD COLUMN ${col}`);
  }
  await d.exec(INDEXES);
  await d.exec(ONE_TIME);
  return d;
}

/** The shared connection (created once per server process, schema ensured on first use). */
export function db(): Promise<Driver> {
  fs.mkdirSync(MEDIA_DIR, { recursive: true });
  if (!g.__viblyDb) g.__viblyDb = open().catch((e) => { g.__viblyDb = undefined; throw e; });
  return g.__viblyDb;
}
export const dbKind = () => (process.env.DATABASE_URL?.trim() ? "postgres" : "sqlite") as "postgres" | "sqlite";
/** Test helper: close and forget the connection. */
export async function closeDb() {
  const d = g.__viblyDb;
  g.__viblyDb = undefined;
  if (d) await (await d).close();
}

/* --------------------------------- Helpers -------------------------------- */

export const all = async <T = Row>(sql: string, ...p: Param[]) => (await (await db()).all(sql, p)) as T[];
export const get = async <T = Row>(sql: string, ...p: Param[]) => (await all<T>(sql, ...p))[0] as T | undefined;
export const run = async (sql: string, ...p: Param[]) => (await db()).run(sql, p);
/** COUNT(*)-style helper: `SELECT COUNT(*) n …` → number. */
export const count = async (sql: string, ...p: Param[]) => Number((await get<{ n: number }>(sql, ...p))?.n ?? 0);

export const uid = (prefix = "") => prefix + crypto.randomUUID().replace(/-/g, "").slice(0, 20);
export const now = () => new Date().toISOString();

function encode(v: unknown): Param {
  if (v === undefined || v === null) return null;
  if (typeof v === "boolean") return v ? 1 : 0;
  if (typeof v === "object") return JSON.stringify(v);
  return v as Param;
}
export async function insert(table: string, data: Record<string, unknown>) {
  const keys = Object.keys(data);
  await run(`INSERT INTO ${table} (${keys.join(",")}) VALUES (${keys.map(() => "?").join(",")})`, ...keys.map((k) => encode(data[k])));
}
export async function update(table: string, id: string, data: Record<string, unknown>) {
  const keys = Object.keys(data);
  if (keys.length) await run(`UPDATE ${table} SET ${keys.map((k) => `${k} = ?`).join(", ")} WHERE id = ?`, ...keys.map((k) => encode(data[k])), id);
}
export function parseJson<T>(s: unknown, fallback: T): T {
  if (typeof s !== "string" || !s) return fallback;
  try { return JSON.parse(s) as T; } catch { return fallback; }
}
export async function audit(actor: "user" | "agent" | "admin" | "system", action: string, userId: string | null, target?: string, data?: unknown) {
  await insert("audit_logs", { id: uid("al_"), user_id: userId, actor, action, target: target ?? null, data: data ?? {}, created_at: now() });
}

/** Small key/value store for settings changed from the app (e.g. sending on/off, AI budget). */
export async function getSetting<T>(key: string, fallback: T): Promise<T> {
  const r = await get<{ value: string }>("SELECT value FROM settings WHERE key = ?", key);
  return r ? parseJson<T>(r.value, fallback) : fallback;
}
export async function setSetting(key: string, value: unknown) {
  const t = now();
  await run("INSERT INTO settings (key, value, updated_at) VALUES (?, ?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at", key, JSON.stringify(value), t);
}
