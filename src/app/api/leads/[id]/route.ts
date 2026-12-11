import { authed, body, param, str, HttpError } from "@/lib/api";
import type { User } from "@/lib/auth";
import { wsOf } from "@/lib/workspace";
import { testModeOn } from "@/lib/flags";
import { all, audit, get, insert, run, uid, update, now, parseJson } from "@/lib/db";
import { latestReport } from "@/lib/research";
import { waLink, normalizePhone, testPhoneRoute, whatsappConfigured } from "@/lib/channels";
import { env } from "@/lib/config";
import { fillLinks, websitesBlock } from "@/lib/outreach/websites";
import { draftFollowup } from "@/lib/outreach/agent";
import { approveAndSend, baseUrl, draftForLeads, handleInbound, isPhoneSuppressed, isSuppressed, leadFacts, leadView, sendReply, suppress, whatsappWindowOpen, LEAD_STATUSES, type Lead, type LeadMessage } from "@/lib/outreach";

const find = async (id: string, user: User) => {
  const l = await get<Lead>("SELECT * FROM leads WHERE id = ? AND workspace = ?", id, wsOf(user));
  if (!l) throw new HttpError(404, "Lead not found");
  return l;
};

export const GET = authed(async ({ params, req, user }) => {
  const l = await find(param(params, "id"), user);
  const messages = await all<LeadMessage>("SELECT * FROM lead_messages WHERE lead_id = ? ORDER BY created_at", l.id);
  const base = baseUrl(req);
  const details = await get<{ data: string; updated_at: string }>("SELECT data, updated_at FROM vendor_details WHERE lead_id = ?", l.id);
  const consents = await all("SELECT channel, basis, text_version, captured_at, withdrawn_at FROM consents WHERE lead_id = ? ORDER BY captured_at", l.id);
  const test = await testModeOn();
  const wa = testPhoneRoute(normalizePhone(l.whatsapp || l.phone), test);
  return {
    lead: leadView(l), messages, research: await latestReport(l.id), consents,
    details: details ? { ...parseJson<Record<string, unknown>>(details.data, {}), updated_at: details.updated_at } : null,
    links: {
      sample: `${base}/s/${l.token}`, join: `${base}/join/${l.token}`, whatsapp: wa && !l.demo ? waLink(wa) : "",
      waTo: l.demo ? "" : wa, websites: websitesBlock(l.category, base),
      test: test ? { email: env.testEmail, phone: env.testPhone } : null,
    },
    /** Can the app send this WhatsApp reply itself (Cloud API connected and their 24-hour window open)? */
    whatsapp: { api: whatsappConfigured(), window: await whatsappWindowOpen(l.id) },
  };
});

export const PATCH = authed(async ({ params, req, user }) => {
  const l = await find(param(params, "id"), user);
  const b = await body(req);
  const patch: Record<string, unknown> = { updated_at: now() };
  if (typeof b.status === "string" && (LEAD_STATUSES as readonly string[]).includes(b.status)) {
    patch.status = b.status;
    if (b.status === "unsubscribed") await suppress(l.email, "Marked by admin");
  }
  if (typeof b.notes === "string") patch.notes = str(b.notes, 4000);
  if (typeof b.email === "string") {
    const e = str(b.email, 120).toLowerCase();
    if (e && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e)) throw new HttpError(400, "Invalid email");
    patch.email = e;
    await syncChannel(l.id, e);
  }
  await update("leads", l.id, patch);
  await audit("user", "leads.edit", user.id, l.id, { fields: Object.keys(patch).filter((k) => k !== "updated_at") });
  return { lead: leadView(await find(l.id, user)) };
}, "edit_leads");

async function syncChannel(leadId: string, email: string) {
  for (const m of await all<{ id: string }>("SELECT id FROM lead_messages WHERE lead_id = ? AND status = 'draft' AND direction = 'out' AND channel != 'whatsapp'", leadId)) await update("lead_messages", m.id, { channel: email ? "email" : "manual" });
}

/** action=log_reply: record a reply they sent by phone/WhatsApp/email and let the AI respond.
 *  action=send: send your own email in this conversation now (or queue it while sending is off). */
export const POST = authed(async ({ params, req, user }) => {
  const l = await find(param(params, "id"), user);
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
    const r = await sendReply(l, str(b.subject, 200) || `Re: ${l.name}`, text, `admin:${user.id}`, base, "email", user.id);
    await audit("user", "messages.send_reply", user.id, l.id, { ok: r.ok });
    if (r.ok) return { ok: true, sent: true, note: "Sent" };
    if ("held" in r && r.held) return { ok: true, sent: false, note: `Saved, not sent: ${r.error}` };
    throw new HttpError(502, r.error || "Could not send");
  }
  if (b.action === "write") {
    // AI writes a message for this one business from its own details (name, type, area, gaps).
    if (["new", "drafted"].includes(l.status)) {
      const r = await draftForLeads([l.id]);
      if (!r.drafted) throw new HttpError(502, r.errors[0] || "Could not write a message");
    } else {
      const first = await get<{ subject: string }>("SELECT subject FROM lead_messages WHERE lead_id = ? AND direction = 'out' AND status = 'sent' ORDER BY created_at LIMIT 1", l.id);
      const f = await draftFollowup(leadFacts(l), first?.subject || "");
      await run("UPDATE lead_messages SET status = 'skipped' WHERE lead_id = ? AND status IN ('draft','failed') AND direction = 'out'", l.id);
      await insert("lead_messages", { id: uid("lm_"), lead_id: l.id, direction: "out", channel: l.email ? "email" : "manual", subject: f.subject, body: f.body, status: "draft", author: "template", kind: "followup", created_at: now() });
    }
    const d = await currentDraft(l.id);
    return { draft: d && { ...d, body: fillLinks(d.body, l, base) } };
  }
  if (b.action === "send_email") {
    // Sends exactly the text the person wrote or checked in the panel: pressing Send is the approval.
    const subject = str(b.subject, 200), text = str(b.body, 6000);
    if (!l.email) throw new HttpError(400, "This business has no email. Add one, or use WhatsApp.");
    if (!subject || !text) throw new HttpError(400, "Write a subject and a message");
    if (await isSuppressed(l.email)) throw new HttpError(400, "This address asked not to be emailed.");
    const d = await currentDraft(l.id);
    let mid = d?.id;
    if (d) await update("lead_messages", d.id, { subject, body: text, channel: "email", needs_human: false });
    else {
      mid = uid("lm_");
      await insert("lead_messages", { id: mid, lead_id: l.id, direction: "out", channel: "email", subject, body: text, status: "draft", author: `admin:${user.id}`, kind: ["new", "drafted"].includes(l.status) ? "first" : "reply", created_at: now() });
    }
    const r = await approveAndSend([mid!], base, user.id);
    const m = await get<{ status: string; error: string | null }>("SELECT status, error FROM lead_messages WHERE id = ?", mid!);
    if (m?.status === "sent") return { ok: true, sent: true, note: (await testModeOn()) ? `Sent to the test address ${env.testEmail} (test mode)` : `Email sent to ${l.email}` };
    if (m?.status === "failed") throw new HttpError(502, m.error || "Could not send");
    return { ok: true, sent: false, note: r.note || "Approved. It will go out when Sending is switched on in Settings." };
  }
  if (b.action === "send_whatsapp") {
    // Sends from the app through the official WhatsApp Cloud API: only allowed (and free) within
    // 24 hours of their last WhatsApp message. Outside that window the page uses click-to-chat instead.
    const text = str(b.body, 4000);
    if (!text) throw new HttpError(400, "Write a message");
    if (!whatsappConfigured()) throw new HttpError(400, "WhatsApp isn't connected yet. Settings → Connect WhatsApp.");
    if (await isPhoneSuppressed(normalizePhone(l.whatsapp || l.phone))) throw new HttpError(400, "This number asked not to be contacted.");
    if (!(await whatsappWindowOpen(l.id))) throw new HttpError(400, "WhatsApp only allows free replies within 24 hours of their last message. Use “Open in WhatsApp” instead.");
    const d = await currentDraft(l.id);
    if (d) await update("lead_messages", d.id, { status: "skipped", needs_human: false });
    const r = await sendReply(l, "", text, `admin:${user.id}`, base, "whatsapp", user.id);
    await audit("user", "messages.send_whatsapp", user.id, l.id, { ok: r.ok });
    if (r.ok) return { ok: true, sent: true, note: "Sent on WhatsApp" };
    if ("held" in r && r.held) return { ok: true, sent: false, note: `Saved, not sent: ${r.error}` };
    throw new HttpError(502, r.error || "Could not send");
  }
  if (b.action === "whatsapp_sent") {
    // WhatsApp is sent by you from your own phone (free click-to-chat); this records it.
    const text = str(b.body, 6000);
    if (!text) throw new HttpError(400, "Write a message");
    if (await isPhoneSuppressed(normalizePhone(l.whatsapp || l.phone))) throw new HttpError(400, "This number asked not to be contacted.");
    const d = await currentDraft(l.id);
    const fields = { channel: "whatsapp", body: text, status: "sent", external_id: "manual", sent_at: now(), needs_human: false, approved_by: user.id, approved_at: now() };
    if (d) await update("lead_messages", d.id, fields);
    else await insert("lead_messages", { id: uid("lm_"), lead_id: l.id, direction: "out", subject: "", author: `admin:${user.id}`, kind: ["new", "drafted"].includes(l.status) ? "first" : "reply", created_at: now(), ...fields });
    await run("UPDATE leads SET status = CASE WHEN status IN ('new','drafted') THEN 'contacted' ELSE status END, last_contact_at = ?, updated_at = ? WHERE id = ?", now(), now(), l.id);
    await audit("user", "messages.whatsapp_sent", user.id, l.id, {});
    return { ok: true };
  }
  throw new HttpError(400, "Unknown action");
}, "approve_send");

/** The latest unsent message written for this business (a draft or one that failed). */
const currentDraft = (leadId: string) =>
  get<LeadMessage>("SELECT * FROM lead_messages WHERE lead_id = ? AND direction = 'out' AND status IN ('draft','failed') ORDER BY created_at DESC LIMIT 1", leadId);
