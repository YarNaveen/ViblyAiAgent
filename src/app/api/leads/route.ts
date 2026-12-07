import { authed } from "@/lib/api";
import { all, get } from "@/lib/db";
import { env } from "@/lib/config";
import { recoverResearch } from "@/lib/research";
import { emailConfigured, leadView, sentToday, LEAD_STATUSES, type Lead } from "@/lib/outreach";

export const GET = authed(({ req }) => {
  recoverResearch();
  const u = new URL(req.url);
  const status = u.searchParams.get("status") || "";
  const job = u.searchParams.get("job") || "";
  const q = `%${(u.searchParams.get("q") || "").trim()}%`;
  const where = ["(name LIKE ? OR area LIKE ? OR category LIKE ? OR email LIKE ?)"];
  const args: string[] = [q, q, q, q];
  if (job) { where.push("job_id = ?"); args.push(job); }
  if (status === "attention") where.push("id IN (SELECT lead_id FROM lead_messages WHERE needs_human = 1 AND status = 'draft')");
  else if (status) { where.push("status = ?"); args.push(status); }
  const leads = all<Lead>(`SELECT * FROM leads WHERE ${where.join(" AND ")} ORDER BY score DESC, updated_at DESC LIMIT 300`, ...args).map((l) => ({
    ...leadView(l),
    draft: get<{ id: string; subject: string; body: string; channel: string; needs_human: number }>("SELECT id, subject, body, channel, needs_human FROM lead_messages WHERE lead_id = ? AND status IN ('draft','failed') AND direction = 'out' ORDER BY created_at DESC LIMIT 1", l.id) ?? null,
    last: get<{ direction: string; body: string; created_at: string }>("SELECT direction, body, created_at FROM lead_messages WHERE lead_id = ? AND status IN ('sent','received') ORDER BY created_at DESC LIMIT 1", l.id) ?? null,
  }));
  const counts: Record<string, number> = Object.fromEntries(LEAD_STATUSES.map((s) => [s, 0]));
  for (const r of all<{ status: string; n: number }>("SELECT status, COUNT(*) n FROM leads GROUP BY status")) counts[r.status] = r.n;
  counts.attention = get<{ n: number }>("SELECT COUNT(DISTINCT lead_id) n FROM lead_messages WHERE needs_human = 1 AND status = 'draft'")?.n ?? 0;
  counts.all = Object.entries(counts).filter(([k]) => k !== "attention").reduce((a, [, n]) => a + n, 0);
  return {
    leads, counts,
    config: { places: Boolean(env.placesKey), email: emailConfigured(), llm: env.hasAnthropic, inbound: Boolean(env.inboundSecret), publicUrl: env.publicBaseUrl, company: env.outreachCompany, from: env.outreachFrom, address: env.outreachAddress },
    sending: { sentToday: sentToday(), limit: env.outreachDailyLimit, waiting: get<{ n: number }>("SELECT COUNT(*) n FROM lead_messages WHERE status='approved' AND direction='out' AND channel='email'")?.n ?? 0 },
  };
});
