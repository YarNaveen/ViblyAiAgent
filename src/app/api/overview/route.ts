import { authed } from "@/lib/api";
import { snapshot } from "@/lib/assistant";
import { all, get } from "@/lib/db";

const n = (sql: string, ...args: (string | number)[]) => get<{ n: number }>(sql, ...args)?.n ?? 0;
const pct = (a: number, b: number) => (b > 0 ? Math.round((a / b) * 10000) / 100 : 0);

/** Overview dashboard: KPIs, 14-day outreach activity, pipeline and top vendors. Read-only. */
export const GET = authed(() => {
  const s = snapshot();
  const total = s.businesses;
  const reached = n("SELECT COUNT(*) n FROM leads WHERE status IN ('contacted','replied','interested','onboarded','not_interested','unsubscribed')");
  const answered = n("SELECT COUNT(*) n FROM leads WHERE status IN ('replied','interested','onboarded','not_interested')");
  const positive = s.interested + s.onboarded;
  const withEmail = n("SELECT COUNT(*) n FROM leads WHERE email != ''");
  const noEmail = total - withEmail;
  const lost = n("SELECT COUNT(*) n FROM leads WHERE status IN ('not_interested','unsubscribed')");
  const aiReplies = n("SELECT COUNT(*) n FROM lead_messages WHERE author = 'ai-reply' AND status = 'sent'");
  const outSent = n("SELECT COUNT(*) n FROM lead_messages WHERE direction = 'out' AND status = 'sent'");
  const received = n("SELECT COUNT(*) n FROM lead_messages WHERE direction = 'in'");

  // Last 14 days of messages, sent vs received.
  const days: { day: string; out: number; in: number }[] = [];
  for (let i = 13; i >= 0; i--) {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    d.setDate(d.getDate() - i);
    days.push({ day: d.toISOString().slice(0, 10), out: 0, in: 0 });
  }
  const rows = all<{ d: string; direction: string; c: number }>(
    "SELECT substr(created_at,1,10) d, direction, COUNT(*) c FROM lead_messages WHERE created_at >= ? AND status IN ('sent','received') GROUP BY d, direction",
    days[0]!.day,
  );
  for (const r of rows) {
    const day = days.find((x) => x.day === r.d);
    if (day) day[r.direction === "in" ? "in" : "out"] += r.c;
  }

  const top = all<{ id: string; name: string; category: string; area: string; status: string; score: number; rating: number | null }>(
    "SELECT id, name, category, area, status, score, rating FROM leads WHERE status NOT IN ('unsubscribed','not_interested') ORDER BY score DESC, updated_at DESC LIMIT 5",
  );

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
      { id: "onboarded", label: "Onboarded", value: s.onboarded },
    ],
    activity: days,
    top,
    systems: s.systems,
    sending: { sentToday: s.sentToday, limit: s.dailyLimit },
  };
});
