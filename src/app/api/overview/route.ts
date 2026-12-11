import { authed } from "@/lib/api";
import { wsOf } from "@/lib/workspace";
import { snapshot } from "@/lib/assistant";
import { all } from "@/lib/db";
import { costSummary } from "@/lib/costs";

const pct = (a: number, b: number) => (b > 0 ? Math.round((a / b) * 10000) / 100 : 0);

/** Overview dashboard: KPIs, 14-day outreach activity, pipeline and top vendors. Read-only. */
export const GET = authed(async ({ user }) => {
  const ws = wsOf(user);
  // Last 14 days, oldest first.
  const days: { day: string; out: number; in: number }[] = [];
  for (let i = 13; i >= 0; i--) {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    d.setDate(d.getDate() - i);
    days.push({ day: d.toISOString().slice(0, 10), out: 0, in: 0 });
  }
  // Everything in parallel: the database is far away, so waiting on queries one by one is slow.
  const [s, rows, top, costs] = await Promise.all([
    snapshot(ws),
    all<{ d: string; direction: string; c: number }>(
      "SELECT substr(m.created_at,1,10) d, m.direction, COUNT(*) c FROM lead_messages m JOIN leads l ON l.id = m.lead_id WHERE l.workspace = ? AND m.created_at >= ? AND m.status IN ('sent','received') GROUP BY d, m.direction",
      ws, days[0]!.day,
    ),
    all<{ id: string; name: string; category: string; area: string; status: string; score: number; rating: number | null }>(
      "SELECT id, name, category, area, status, score, rating FROM leads WHERE workspace = ? AND status NOT IN ('unsubscribed','not_interested') ORDER BY score DESC, updated_at DESC LIMIT 5", ws,
    ),
    costSummary(),
  ]);
  const total = s.businesses;
  const { reached, answered, withEmail, lost, aiReplies, outSent, received } = s;
  const positive = s.interested + s.onboarded;
  const noEmail = total - withEmail;

  for (const r of rows) {
    const day = days.find((x) => x.day === r.d);
    if (day) day[r.direction === "in" ? "in" : "out"] += Number(r.c);
  }

  return {
    totals: { businesses: total, reached, answered, positive, withEmail, noEmail, lost, aiReplies, outSent, received, demos: s.demos, attention: s.attention, drafts: s.drafts },
    kpis: {
      research: { pct: pct(s.researched, total), done: s.researched, waiting: total - s.researched },
      replies: { pct: pct(answered, reached), done: answered, waiting: reached - answered },
      unreachable: { pct: pct(noEmail, total), found: noEmail, total },
      conversion: { pct: pct(positive, reached), interested: s.interested, onboarded: s.onboarded, lost, drafts: s.drafts },
      sending: { pct: pct(s.sentToday, s.dailyLimit), sentToday: s.sentToday, limit: s.dailyLimit, emailFound: pct(withEmail, total), auto: pct(aiReplies, Math.max(1, outSent)) },
    },
    pipeline: [
      { id: "new", label: "New", value: s.fresh },
      { id: "drafted", label: "Drafted", value: s.drafts },
      { id: "contacted", label: "Contacted", value: s.contacted },
      { id: "replied", label: "Replied", value: s.replied },
      { id: "interested", label: "Interested", value: s.interested },
      { id: "onboarded", label: "Details received", value: s.onboarded },
    ],
    activity: days,
    top,
    systems: s.systems,
    sending: { sentToday: s.sentToday, limit: s.dailyLimit, on: s.sendingOn, queued: s.queued },
    ai: { state: s.ai.state, message: s.ai.message, budget: s.ai.budgetUsd, spent: Math.round(s.ai.spentUsd * 10000) / 10000 },
    costs,
  };
});
