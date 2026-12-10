import { authed } from "@/lib/api";
import { wsOf } from "@/lib/workspace";
import { all, audit } from "@/lib/db";

const csv = (v: unknown) => {
  const s = v == null ? "" : String(v);
  // Neutralise spreadsheet formulas and quote every cell.
  const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return `"${safe.replace(/"/g, '""')}"`;
};

/** Download the pipeline as CSV (owner/admin). Sample businesses are excluded unless ?samples=1. */
export const GET = authed(async ({ req, user }) => {
  const samples = new URL(req.url).searchParams.get("samples") === "1";
  const rows = await all<Record<string, unknown>>(
    `SELECT l.name, l.category, l.area, l.city, l.status, l.score, l.email, l.phone, l.website, l.rating, l.reviews, l.source, l.source_ref, l.research_status, l.last_contact_at, l.created_at,
       (SELECT COUNT(*) FROM lead_messages m WHERE m.lead_id = l.id AND m.direction = 'out' AND m.status = 'sent') AS sent,
       (SELECT COUNT(*) FROM lead_messages m WHERE m.lead_id = l.id AND m.direction = 'in') AS received
     FROM leads l WHERE l.workspace = ? ${samples ? "" : "AND l.demo = 0"} ORDER BY l.score DESC, l.updated_at DESC`, wsOf(user),
  );
  const cols = ["name", "category", "area", "city", "status", "score", "email", "phone", "website", "rating", "reviews", "source", "source_ref", "research_status", "last_contact_at", "created_at", "sent", "received"];
  const body = [cols.join(","), ...rows.map((r) => cols.map((c) => csv(r[c])).join(","))].join("\r\n");
  await audit("user", "reports.export", user.id, undefined, { rows: rows.length });
  return new Response("\uFEFF" + body, { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="vibly-vendors-${new Date().toISOString().slice(0, 10)}.csv"` } });
}, "export");
