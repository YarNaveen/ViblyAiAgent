import { authed } from "@/lib/api";
import { all } from "@/lib/db";
import { wsOf } from "@/lib/workspace";
import { whatsappConfigured } from "@/lib/channels";
import { inboxConfigured } from "@/lib/inbox";

type Row = {
  lead_id: string; name: string; category: string; area: string; status: string; email: string; phone: string; whatsapp: string;
  channel: string; direction: string; body: string; created_at: string;
};

/**
 * Inbox: every business that wrote back (by email or WhatsApp), newest first, with its last
 * message, unread replies and whether it is waiting for our answer. One query per kind.
 * Filters: f = all | unread | waiting | email | whatsapp.
 */
export const GET = authed(async ({ req, user }) => {
  const ws = wsOf(user);
  const f = new URL(req.url).searchParams.get("f") || "all";
  // Latest sent/received message per business that has written to us at least once.
  const rows = await all<Row>(
    `SELECT l.id lead_id, l.name, l.category, l.area, l.status, l.email, l.phone, l.whatsapp, m.channel, m.direction, m.body, m.created_at
       FROM leads l JOIN lead_messages m ON m.lead_id = l.id
      WHERE l.workspace = ? AND m.status IN ('sent','received')
        AND l.id IN (SELECT lead_id FROM lead_messages WHERE direction = 'in')
      ORDER BY m.created_at DESC LIMIT 2000`, ws);
  const [unreadRows, channelRows, draftRows] = await Promise.all([
    all<{ lead_id: string; n: number }>(`SELECT m.lead_id, COUNT(*) n FROM lead_messages m JOIN leads l ON l.id = m.lead_id WHERE l.workspace = ? AND m.direction = 'in' AND m.read_at IS NULL GROUP BY m.lead_id`, ws),
    all<{ lead_id: string; channel: string }>(`SELECT DISTINCT m.lead_id, m.channel FROM lead_messages m JOIN leads l ON l.id = m.lead_id WHERE l.workspace = ? AND m.direction = 'in'`, ws),
    all<{ lead_id: string }>(`SELECT DISTINCT m.lead_id FROM lead_messages m JOIN leads l ON l.id = m.lead_id WHERE l.workspace = ? AND m.direction = 'out' AND m.status IN ('draft','failed') AND m.kind = 'reply'`, ws),
  ]);
  const unread = new Map(unreadRows.map((r) => [r.lead_id, Number(r.n)]));
  const drafts = new Set(draftRows.map((r) => r.lead_id));
  const channels = new Map<string, Set<string>>();
  for (const r of channelRows) (channels.get(r.lead_id) ?? channels.set(r.lead_id, new Set()).get(r.lead_id)!).add(r.channel);

  const seen = new Set<string>();
  const all_ = [];
  for (const r of rows) {
    if (seen.has(r.lead_id)) continue;
    seen.add(r.lead_id);
    const via = [...(channels.get(r.lead_id) || [])];
    all_.push({
      id: r.lead_id, name: r.name, category: r.category, area: r.area, status: r.status,
      last: { direction: r.direction, channel: r.channel, body: r.body.slice(0, 160), at: r.created_at },
      unread: unread.get(r.lead_id) || 0,
      // Waiting for us: their message is the newest one, or an answer is drafted and not sent yet.
      waiting: r.direction === "in" || drafts.has(r.lead_id),
      aiDraft: drafts.has(r.lead_id),
      via: via.length ? via : [r.channel],
    });
  }
  const counts = {
    all: all_.length,
    unread: all_.filter((c) => c.unread > 0).length,
    waiting: all_.filter((c) => c.waiting).length,
    email: all_.filter((c) => c.via.includes("email")).length,
    whatsapp: all_.filter((c) => c.via.includes("whatsapp")).length,
  };
  const list = f === "unread" ? all_.filter((c) => c.unread > 0) : f === "waiting" ? all_.filter((c) => c.waiting)
    : f === "email" || f === "whatsapp" ? all_.filter((c) => c.via.includes(f)) : all_;
  return { conversations: list, counts, connected: { email: inboxConfigured(), whatsapp: whatsappConfigured() } };
});

