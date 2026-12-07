import { authed, body, param, str, HttpError } from "@/lib/api";
import { all, get, update, now, parseJson } from "@/lib/db";
import { latestReport } from "@/lib/research";
import { baseUrl, handleInbound, leadView, sendReply, suppress, LEAD_STATUSES, type Lead, type LeadMessage } from "@/lib/outreach";

const find = (id: string) => {
  const l = get<Lead>("SELECT * FROM leads WHERE id = ?", id);
  if (!l) throw new HttpError(404, "Lead not found");
  return l;
};

export const GET = authed(({ params, req }) => {
  const l = find(param(params, "id"));
  const messages = all<LeadMessage>("SELECT * FROM lead_messages WHERE lead_id = ? ORDER BY created_at", l.id);
  const base = baseUrl(req);
  const details = get<{ data: string; updated_at: string }>("SELECT data, updated_at FROM vendor_details WHERE lead_id = ?", l.id);
  return { lead: leadView(l), messages, research: latestReport(l.id), details: details ? { ...parseJson<Record<string, unknown>>(details.data, {}), updated_at: details.updated_at } : null, links: { sample: `${base}/s/${l.token}`, join: `${base}/join/${l.token}` } };
});

export const PATCH = authed(async ({ params, req }) => {
  const l = find(param(params, "id"));
  const b = await body(req);
  const patch: Record<string, unknown> = { updated_at: now() };
  if (typeof b.status === "string" && (LEAD_STATUSES as readonly string[]).includes(b.status)) {
    patch.status = b.status;
    if (b.status === "unsubscribed") suppress(l.email, "Marked by admin");
  }
  if (typeof b.notes === "string") patch.notes = str(b.notes, 4000);
  if (typeof b.email === "string") {
    const e = str(b.email, 120).toLowerCase();
    if (e && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e)) throw new HttpError(400, "Invalid email");
    patch.email = e;
    syncChannel(l.id, e);
  }
  update("leads", l.id, patch);
  return { lead: leadView(find(l.id)) };
});

function syncChannel(leadId: string, email: string) {
  for (const m of all<{ id: string }>("SELECT id FROM lead_messages WHERE lead_id = ? AND status = 'draft' AND direction = 'out'", leadId)) update("lead_messages", m.id, { channel: email ? "email" : "manual" });
}

/** action=log_reply: record a reply they sent by phone/WhatsApp/email and let the AI respond.
 *  action=send: send your own email in this conversation now. */
export const POST = authed(async ({ params, req, user }) => {
  const l = find(param(params, "id"));
  const b = await body(req);
  const base = baseUrl(req);
  if (b.action === "log_reply") {
    const text = str(b.text, 6000);
    if (!text) throw new HttpError(400, "Paste what they said");
    return { decision: await handleInbound(l, text, str(b.subject, 200), base, "logged") };
  }
  if (b.action === "send") {
    const text = str(b.body, 6000);
    if (!text) throw new HttpError(400, "Write a message");
    if (!l.email) throw new HttpError(400, "This business has no email. Contact them by phone or WhatsApp.");
    const r = await sendReply(l, str(b.subject, 200) || `Re: ${l.name}`, text, `admin:${user.id}`, base);
    if (!r.ok) throw new HttpError(502, r.error || "Could not send");
    return { ok: true };
  }
  throw new HttpError(400, "Unknown action");
});
