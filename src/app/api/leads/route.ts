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
  else if (status) { where.push("status = ?"); args.push(status); }
  const rows = await all<Lead>(`SELECT * FROM leads WHERE ${where.join(" AND ")} ORDER BY score DESC, updated_at DESC LIMIT 300`, ...args);
  // One query per kind (not per vendor): the database may be far away, so round trips matter.
  type Draft = { lead_id: string; id: string; subject: string; body: string; channel: string; needs_human: number; kind: string };
  type Last = { lead_id: string; direction: string; body: string; created_at: string };
  const ids = rows.map((l) => l.id);
  const marks = ids.map(() => "?").join(",") || "''";
  const [drafts, lasts, statusRows, attention, ai, sendingOn, sent, waiting] = await Promise.all([
    ids.length ? all<Draft>(`SELECT lead_id, id, subject, body, channel, needs_human, kind FROM lead_messages WHERE lead_id IN (${marks}) AND status IN ('draft','failed') AND direction = 'out' ORDER BY created_at DESC`, ...ids) : Promise.resolve([] as Draft[]),
    ids.length ? all<Last>(`SELECT lead_id, direction, body, created_at FROM lead_messages WHERE lead_id IN (${marks}) AND status IN ('sent','received') ORDER BY created_at DESC`, ...ids) : Promise.resolve([] as Last[]),
    all<{ status: string; n: number }>("SELECT status, COUNT(*) n FROM leads WHERE workspace = ? GROUP BY status", ws),
    count("SELECT COUNT(DISTINCT m.lead_id) n FROM lead_messages m JOIN leads l ON l.id = m.lead_id WHERE l.workspace = ? AND m.needs_human = 1 AND m.status = 'draft'", ws),
    aiStatus(), sendingEnabled(), sentToday(), queuedCount(),
  ]);
  const test = await testModeOn();
  const firstBy = <T extends { lead_id: string }>(list: T[]) => {
    const m = new Map<string, Omit<T, "lead_id">>();
    for (const { lead_id, ...rest } of list) if (!m.has(lead_id)) m.set(lead_id, rest);
    return m;
  };
  const draftBy = firstBy(drafts), lastBy = firstBy(lasts);
  const base = baseUrl(req);
  // For sending from the list: the WhatsApp number to open (test number in test mode) and the
  // draft with its links filled in, ready to paste into WhatsApp.
  const leads = rows.map((l) => {
    const draft = draftBy.get(l.id) ?? null;
    return {
      ...leadView(l), draft, last: lastBy.get(l.id) ?? null,
      wa: l.demo ? "" : testPhoneRoute(normalizePhone(l.whatsapp || l.phone), test),
      waText: draft?.body ? whatsappText(draft.body, l, base) : "",
    };
  });
  const counts: Record<string, number> = Object.fromEntries(LEAD_STATUSES.map((s) => [s, 0]));
  for (const r of statusRows) counts[r.status] = Number(r.n);
  counts.attention = attention;
  counts.all = Object.entries(counts).filter(([k]) => k !== "attention").reduce((a, [, n]) => a + n, 0);
  return {
    leads, counts,
    config: {
      places: discoverySource() !== "demo", discovery: discoverySource(), email: emailConfigured(), sendingOn, llm: ai.state === "ready", aiReason: ai.message,
      inbound: Boolean(env.inboundSecret || env.resendWebhookSecret), publicUrl: env.publicBaseUrl, company: env.outreachCompany, from: env.outreachFrom, address: env.outreachAddress,
    },
    sending: { sentToday: sent, limit: env.outreachDailyLimit, waiting, on: sendingOn },
  };
});
