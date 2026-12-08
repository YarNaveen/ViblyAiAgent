/**
 * Records the data the static web preview shows (src/demo/fixtures.json) from a running local server.
 *
 *   DEMO_EMAIL=... DEMO_PASSWORD=... node scripts/record-demo.mjs [http://localhost:3100]
 *
 * Uses a local team account. The account's name and email are replaced with a demo user, and
 * demo video URLs are pointed at the files in public/ so GitHub Pages can serve them.
 */
import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

const base = process.argv[2] || "http://localhost:3100";
const root = process.cwd();
const { DEMO_EMAIL: email, DEMO_PASSWORD: password } = process.env;
if (!email || !password) throw new Error("Set DEMO_EMAIL and DEMO_PASSWORD");

const login = await fetch(`${base}/api/auth/login`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email, password }) });
if (!login.ok) throw new Error(`Login failed (${login.status})`);
const cookie = login.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ");
const get = async (p) => {
  const r = await fetch(base + p, { headers: { cookie } });
  if (!r.ok) throw new Error(`${p} -> ${r.status}`);
  return r.json();
};

const F = { get: {}, chat: {} };
F.get["/api/auth/me"] = { user: { name: "Demo User", email: "demo@vibly.app" }, setupNeeded: false };
F.get["/api/leads"] = await get("/api/leads");
for (const l of F.get["/api/leads"].leads) F.get[`/api/leads/${l.id}`] = await get(`/api/leads/${l.id}`);
for (const p of ["/api/overview", "/api/discovery", "/api/media"]) F.get[p] = await get(p);
for (const h of [9, 14, 20]) F.get[`/api/assistant/briefing?hour=${h}`] = await get(`/api/assistant/briefing?hour=${h}`);

// Read-only questions get real recorded answers, keyed by intent; actions are explained in the browser.
const questions = {
  status: "Give me a status report", attention: "What needs my attention?", best: "Who are the best leads?", jobs: "How are the discovery jobs?",
  "explain:overview": "How does this work?", "explain:research": "Explain research", "explain:discovery": "Explain discover", "explain:vendors": "Explain the vendor pipeline",
  "explain:messages": "Explain approve", "explain:replies": "Explain replies", "explain:demos": "Explain demo videos", "explain:details": "Explain the details form", "explain:safety": "Explain safety rules",
};
for (const [key, text] of Object.entries(questions)) {
  const r = await fetch(`${base}/api/assistant/chat`, { method: "POST", headers: { "Content-Type": "application/json", cookie }, body: JSON.stringify({ text, history: [] }) });
  if (r.ok) F.chat[key] = await r.json();
}

// Demo videos: only the ones in public/ go into the preview, served as static files.
const db = new DatabaseSync(path.join(process.env.DATA_DIR || path.join(root, "data"), "outreach.db"));
const files = Object.fromEntries(db.prepare("SELECT id, path FROM demo_media WHERE path LIKE 'public:%'").all().map((m) => [m.id, m.path.slice(7)]));
F.get["/api/media"].media = F.get["/api/media"].media.filter((m) => files[m.id]);
let json = JSON.stringify(F);
json = json.replace(/\/api\/media\/(dm_[A-Za-z0-9]+)/g, (m, id) => (files[id] ? `@BASE@/${files[id]}` : m));
json = json.split(email).join("demo@vibly.app").split(base).join("@BASE@");

fs.mkdirSync(path.join(root, "src/demo"), { recursive: true });
fs.writeFileSync(path.join(root, "src/demo/fixtures.json"), json);
console.log(`Recorded ${Object.keys(F.get).length} responses, ${Object.keys(F.chat).length} chat answers, ${F.get["/api/media"].media.length} videos (${(json.length / 1024).toFixed(0)} KB)`);
