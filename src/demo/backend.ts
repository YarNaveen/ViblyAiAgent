/**
 * In-browser stand-in for the API, used only by the static web preview (GitHub Pages), where no
 * server runs. Answers come from fixtures.json (recorded from a local server with sample data by
 * scripts/record-demo.mjs). Changes to vendors (status, email, notes) are kept in this browser.
 */
import fixtures from "./fixtures.json";

type Lead = Record<string, unknown> & { id: string; status: string; name?: string; area?: string; category?: string; email?: string | null; job_id?: string | null };
type Reply = { reply: string; speak: string };
type Fixtures = { get: Record<string, unknown>; chat: Record<string, Reply> };

const BASE = process.env.NEXT_PUBLIC_BASE_PATH || "";
const F = JSON.parse(JSON.stringify(fixtures).split("@BASE@").join(BASE)) as Fixtures;
const KEY = "vibly-demo:leads";
const clone = <T,>(v: T): T => JSON.parse(JSON.stringify(v));

export class DemoError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

type Edits = Record<string, Partial<Lead>>;
function edits(): Edits {
  try { return JSON.parse(localStorage.getItem(KEY) || "{}") as Edits; } catch { return {}; }
}
function saveEdit(id: string, patch: Partial<Lead>) {
  const all = edits();
  all[id] = { ...all[id], ...patch };
  try { localStorage.setItem(KEY, JSON.stringify(all)); } catch { /* storage full: changes last for this visit */ }
}

const base = F.get["/api/leads"] as { leads: Lead[]; counts: Record<string, number> } & Record<string, unknown>;
const attention = new Set(
  base.leads.filter((l) => (l.draft as { needs_human?: number } | null)?.needs_human).map((l) => l.id),
);
function leads(): Lead[] {
  const e = edits();
  return base.leads.map((l) => ({ ...l, ...e[l.id] }));
}
function leadList(query: string) {
  const u = new URLSearchParams(query);
  const status = u.get("status") || "";
  const job = u.get("job") || "";
  const q = (u.get("q") || "").trim().toLowerCase();
  const all = leads();
  const list = all.filter((l) =>
    (!q || [l.name, l.area, l.category, l.email].some((v) => String(v || "").toLowerCase().includes(q))) &&
    (!job || l.job_id === job) &&
    (status === "attention" ? attention.has(l.id) : !status || l.status === status));
  const counts: Record<string, number> = Object.fromEntries(Object.keys(base.counts).map((k) => [k, 0]));
  for (const l of all) counts[l.status] = (counts[l.status] || 0) + 1;
  counts.attention = all.filter((l) => attention.has(l.id)).length;
  counts.all = all.length;
  return { ...clone(base), leads: clone(list), counts };
}

/* ------------------------------ Assistant ------------------------------ */

const TOPICS: [RegExp, string][] = [
  [/research|report|verified|assumption/i, "research"], [/discover|find|search|job/i, "discovery"], [/vendor|pipeline|lead|status/i, "vendors"],
  [/message|approve|draft|email|whatsapp|send/i, "messages"], [/repl|answer|respond/i, "replies"], [/demo|video|upload/i, "demos"],
  [/detail|form|onboard/i, "details"], [/safe|rule|privacy|legal|spam/i, "safety"],
];
const PREVIEW = "This is the web preview with sample businesses, so I can't take actions here. In the full app I would do that for you. Ask me for a status report, who needs your attention, or how anything works.";
function intent(t: string): string {
  if (/\b(?:find|discover|search(?: for)?|look for|get)\s+(?:me\s+)?(?:some\s+)?(.+?)\s+(?:in|at|near|around)\s+(.+)$/i.test(t)) return "action";
  if (/\b(send|email them|message them now)\b/i.test(t) && !/how|what|explain/i.test(t)) return "action";
  if (/\b(write|draft|prepare)\b.*\b(message|email|pitch)/i.test(t)) return "action";
  if (/\bresearch\b/i.test(t) && !/\b(how|what|explain)\b/i.test(t)) return "action";
  if (/\b(pause|resume|continue)\b/i.test(t)) return "action";
  if (/attention|needs? me|pending|to ?do|urgent|priorit/i.test(t)) return "attention";
  if (/\b(best|top|hottest|strongest)\b.*\b(lead|business|vendor|prospect)/i.test(t)) return "best";
  if (/\bjobs?\b|discovery status/i.test(t)) return "jobs";
  if (/how (does|do)|explain|what (is|are|does)|help|tour|guide|tell me about/i.test(t)) {
    const topic = /how (does|do) (this|it|vibly|everything) work|tour|^help/i.test(t) ? "overview" : TOPICS.find(([re]) => re.test(t))?.[1] || "overview";
    return `explain:${topic}`;
  }
  if (/status|report|brief|summary|update|what'?s (up|happening|new)|how are we/i.test(t)) return "status";
  return "chat";
}
function chat(text: string): Reply {
  const key = intent(text.trim());
  const recorded = F.chat[key];
  if (recorded) return clone(recorded);
  if (key === "chat" && /^(hi|hello|hey|namaste|good (morning|afternoon|evening))\b/i.test(text.trim())) {
    const r = "Hello! I'm Vibly, your outreach agent. Ask me for a status report, who needs your attention, or how I work.";
    return { reply: r, speak: r };
  }
  return { reply: PREVIEW, speak: PREVIEW };
}

/* -------------------------------- Router -------------------------------- */

const FULL_APP = "runs in the full app. This web preview shows sample data.";

export async function demoApi(method: string, path: string, body: Record<string, unknown>): Promise<unknown> {
  const [p, query = ""] = path.split("?");
  await new Promise((r) => setTimeout(r, 150)); // feel like a network call

  if (method === "GET") {
    if (p === "/api/leads") return leadList(query);
    if (p.startsWith("/api/assistant/briefing")) {
      const h = Number(new URLSearchParams(query).get("hour") ?? 9);
      return clone(F.get[`/api/assistant/briefing?hour=${h < 12 ? 9 : h < 17 ? 14 : 20}`]);
    }
    const lead = /^\/api\/leads\/([^/]+)$/.exec(p);
    if (lead) {
      const d = F.get[p] as { lead: Lead } | undefined;
      if (!d) throw new DemoError(404, "Vendor not found");
      const out = clone(d);
      out.lead = { ...out.lead, ...edits()[lead[1]] };
      return out;
    }
    if (F.get[p] !== undefined) return clone(F.get[p]);
    return {};
  }

  if (p.startsWith("/api/auth/")) return p === "/api/auth/logout" ? { ok: true } : clone(F.get["/api/auth/me"]);
  if (p === "/api/assistant/chat") return chat(String(body.text || ""));

  const lead = /^\/api\/leads\/([^/]+)$/.exec(p);
  if (lead && lead[1] !== "approve" && lead[1] !== "draft" && lead[1] !== "search") {
    if (method === "PATCH") {
      const patch: Partial<Lead> = {};
      for (const k of ["status", "email", "notes"]) if (k in body) patch[k] = body[k];
      saveEdit(lead[1], patch);
      return { lead: { ...((F.get[p] as { lead: Lead }).lead), ...edits()[lead[1]] } };
    }
    if (body.action === "log_reply") throw new DemoError(400, `Reading replies ${FULL_APP}`);
    throw new DemoError(400, `Sending messages ${FULL_APP}`);
  }
  if (p === "/api/leads/search" || p === "/api/discovery") throw new DemoError(400, `Finding new businesses ${FULL_APP}`);
  if (p.startsWith("/api/discovery/")) throw new DemoError(400, `Discovery jobs ${FULL_APP}`);
  if (p === "/api/leads/approve" || p.startsWith("/api/leads/messages/")) throw new DemoError(400, `Sending messages ${FULL_APP}`);
  if (p === "/api/leads/draft") throw new DemoError(400, `Writing messages with AI ${FULL_APP}`);
  if (p === "/api/research") throw new DemoError(400, `Researching businesses ${FULL_APP}`);
  if (p.startsWith("/api/media")) throw new DemoError(400, `Uploading and deleting videos ${FULL_APP}`);
  return { ok: true };
}

/** Answers the app's /api requests in the browser instead of the network. */
export function installDemoFetch() {
  const real = window.fetch.bind(window);
  window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(typeof input === "string" ? input : input instanceof URL ? input.href : input.url, location.href);
    let path = url.pathname;
    if (BASE && path.startsWith(BASE + "/")) path = path.slice(BASE.length);
    if (url.origin !== location.origin || !path.startsWith("/api/")) return real(input, init);
    const method = (init?.method || (input instanceof Request ? input.method : "GET")).toUpperCase();
    let body: Record<string, unknown> = {};
    if (typeof init?.body === "string") try { body = JSON.parse(init.body) as Record<string, unknown>; } catch { /* not JSON */ }
    try {
      const data = await demoApi(method, path + url.search, body);
      return new Response(JSON.stringify(data), { status: 200, headers: { "Content-Type": "application/json" } });
    } catch (e) {
      const status = e instanceof DemoError ? e.status : 500;
      return new Response(JSON.stringify({ error: e instanceof Error ? e.message : String(e) }), { status, headers: { "Content-Type": "application/json" } });
    }
  };
}
