import { authed } from "@/lib/api";
import { wsOf } from "@/lib/workspace";

import { all, count } from "@/lib/db";
import { LEAD_STATUSES } from "@/lib/outreach";
import { unreadCount } from "@/lib/inbox";

/**
 * Vendor counts per pipeline stage, for the sidebar. Two small queries, so it stays fast when the
 * sidebar refreshes on every page change (the full /api/leads list is much heavier).
 */
export const GET = authed(async ({ user }) => {
  const ws = wsOf(user);
  const [rows, attention, unread] = await Promise.all([
    all<{ status: string; n: number }>("SELECT status, COUNT(*) n FROM leads WHERE workspace = ? GROUP BY status", ws),
    count("SELECT COUNT(DISTINCT m.lead_id) n FROM lead_messages m JOIN leads l ON l.id = m.lead_id WHERE l.workspace = ? AND m.needs_human = 1 AND m.status = 'draft'", ws),
    unreadCount(ws),
  ]);
  const counts: Record<string, number> = Object.fromEntries(LEAD_STATUSES.map((s) => [s, 0]));
  for (const r of rows) counts[r.status] = Number(r.n);
  const all_ = Object.values(counts).reduce((a, n) => a + n, 0);
  return { counts: { ...counts, attention, all: all_, unread } };
});
