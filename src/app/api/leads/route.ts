import { authed } from "@/lib/api";
import { wsOf } from "@/lib/workspace";

import { all, count } from "@/lib/db";
import { env } from "@/lib/config";
import { aiStatus } from "@/lib/ai";
import { sendingEnabled, testModeOn } from "@/lib/flags";
import { recoverResearch } from "@/lib/research";
import { discoverySource } from "@/lib/outreach/find";
import { baseUrl, emailConfigured, leadView, queuedCount, sentToday, LEAD_STATUSES, type Lead } from "@/lib/outreach";
import { normalizePhone, testPhoneRoute } from "@/lib/channels";
import { whatsappText } from "@/lib/outreach/websites";
import { canTrack } from "@/lib/outreach/tracking";
import { inboxConfigured } from "@/lib/inbox";

/** Leads we emailed, and those of them that opened (or clicked) one of our emails. */
const SENT_EMAIL = "SELECT lead_id FROM lead_messages WHERE direction = 'out' AND status = 'sent' AND channel = 'email'";
const OPENED = `${SENT_EMAIL} AND open_count > 0`;

export const GET = authed(async ({ req, user }) => {
  const ws = wsOf(user);
  await recoverResearch();
  const u = new URL(req.url);
  const status = u.searchParams.get("status") || "";
  const job = u.searchParams.get("job") || "";
  const q = `%${(u.searchParams.get("q") || "").trim()}%`;
  const where = ["workspace = ?", "(name LIKE ? OR area LIKE ? OR category LIKE ? OR email LIKE ?)"];
  const args: string[] = [ws, q, q, q, q];
  if (job) { where.push("job_id = ?"); args.push(job); }
  if (status === "attention") where.push("id IN (SELECT lead_id FROM lead_messages WHERE needs_human = 1 AND status = 'draft')");
  else if (status === "opened") where.push(`id IN (${OPENED})`);
  else if (status === "unopened") where.push(`id IN (${SENT_EMAIL}) AND id NOT IN (${OPENED})`);
  else if (status) { where.push("status = ?"); args.push(status); }
  const rows = await all<Lead>(`SELECT * FROM leads WHERE ${where.join(" AND ")} ORDER BY score DESC, updated_at DESC LIMIT 300`, ...args);
  // One query per kind (not per vendor): the database may be far away, so round trips matter.
  type Draft = { lead_id: string; id: string; subject: string; body: string; channel: string; needs_human: number; kind: string };
  type Last = { lead_id: string; direction: string; body: string; created_at: string };
  type Track = { lead_id: string; sent_at: string | null; opened_at: string | null; last_opened_at: string | null; open_count: number; clicked_at: string | null; click_count: number };
  const ids = rows.map((l) => l.id);
  const marks = ids.map(() => "?").join(",") || "''";
  const [drafts, lasts, tracks, statusRows, attention, openedN, unopenedN, ai, sendingOn, sent, waiting] = await Promise.all([
    ids.length ? all<Draft>(`SELECT lead_id, id, subject, body, channel, needs_human, kind FROM lead_messages WHERE lead_id IN (${marks}) AND status IN ('draft','failed') AND direction = 'out' ORDER BY created_at DESC`, ...ids) : Promise.resolve([] as Draft[]),
    ids.length ? all<Last>(`SELECT lead_id, direction, body, created_at FROM lead_messages WHERE lead_id IN (${marks}) AND status IN ('sent','received') ORDER BY created_at DESC`, ...ids) : Promise.resolve([] as Last[]),
    ids.length ? all<Track>(`SELECT lead_id, sent_at, opened_at, last_opened_at, open_count, clicked_at, click_count FROM lead_messages WHERE lead_id IN (${marks}) AND direction = 'out' AND status = 'sent' AND channel = 'email' ORDER BY sent_at DESC`, ...ids) : Promise.resolve([] as Track[]),
    all<{ status: string; n: number }>("SELECT status, COUNT(*) n FROM leads WHERE workspace = ? GROUP BY status", ws),
    count("SELECT COUNT(DISTINCT m.lead_id) n FROM lead_messages m JOIN leads l ON l.id = m.lead_id WHERE l.workspace = ? AND m.needs_human = 1 AND m.status = 'draft'", ws),
    count(`SELECT COUNT(*) n FROM leads WHERE workspace = ? AND id IN (${OPENED})`, ws),
    count(`SELECT COUNT(*) n FROM leads WHERE workspace = ? AND id IN (${SENT_EMAIL}) AND id NOT IN (${OPENED})`, ws),
    aiStatus(), sendingEnabled(), sentToday(ws), queuedCount(ws),
  ]);
  const test = await testModeOn();
  const firstBy = <T extends { lead_id: string }>(list: T[]) => {
    const m = new Map<string, Omit<T, "lead_id">>();
    for (const { lead_id, ...rest } of list) if (!m.has(lead_id)) m.set(lead_id, rest);
    return m;
  };
  const draftBy = firstBy(drafts), lastBy = firstBy(lasts);
  // Email tracking per lead: totals over every email we sent them, plus the latest send.
  const trackBy = new Map<string, { sent: number; sentAt: string | null; opens: number; openedAt: string | null; lastOpenedAt: string | null; clicks: number; clickedAt: string | null }>();
  for (const t of tracks) {
    const cur = trackBy.get(t.lead_id) ?? { sent: 0, sentAt: t.sent_at, opens: 0, openedAt: null, lastOpenedAt: null, clicks: 0, clickedAt: null };
    cur.sent += 1;
    cur.opens += Number(t.open_count || 0);
    cur.clicks += Number(t.click_count || 0);
    if (t.opened_at && (!cur.openedAt || t.opened_at < cur.openedAt)) cur.openedAt = t.opened_at;
    if (t.last_opened_at && (!cur.lastOpenedAt || t.last_opened_at > cur.lastOpenedAt)) cur.lastOpenedAt = t.last_opened_at;
    if (t.clicked_at && (!cur.clickedAt || t.clicked_at < cur.clickedAt)) cur.clickedAt = t.clicked_at;
    trackBy.set(t.lead_id, cur);
  }
  const base = baseUrl(req);
  // For sending from the list: the WhatsApp number to open (test number in test mode) and the
  // draft with its links filled in, ready to paste into WhatsApp.
  const leads = rows.map((l) => {
    const draft = draftBy.get(l.id) ?? null;
    return {
      ...leadView(l), draft, last: lastBy.get(l.id) ?? null, track: trackBy.get(l.id) ?? null,
      wa: l.demo ? "" : testPhoneRoute(normalizePhone(l.whatsapp || l.phone), test),
      waText: draft?.body ? whatsappText(draft.body, l, base) : "",
    };
  });
  const counts: Record<string, number> = Object.fromEntries(LEAD_STATUSES.map((s) => [s, 0]));
  for (const r of statusRows) counts[r.status] = Number(r.n);
  counts.all = Object.values(counts).reduce((a, n) => a + n, 0);
  counts.attention = attention;
  counts.opened = openedN;
  counts.unopened = unopenedN;
  return {
    leads, counts,
    config: {
      places: discoverySource() !== "demo", discovery: discoverySource(), email: emailConfigured(), sendingOn, llm: ai.state === "ready", aiReason: ai.message,
      tracking: canTrack(base), inbound: inboxConfigured() || Boolean(env.inboundSecret || env.resendWebhookSecret), publicUrl: env.publicBaseUrl, company: env.outreachCompany, from: env.outreachFrom, address: env.outreachAddress,
    },
    sending: { sentToday: sent, limit: ws === "main" ? env.outreachDailyLimit : Math.min(env.workspaceDailyLimit, env.outreachDailyLimit), waiting, on: sendingOn },
  };
});
