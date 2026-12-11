import crypto from "node:crypto";
import { addTracking, canTrack } from "./tracking";
import { env } from "../config";
import { all, audit, count, get, getSetting, insert, now, parseJson, run, uid, update } from "../db";
import { sendingEnabled } from "../flags";
import { fillLinks, whatsappText } from "./websites";
import { bodyToHtml, bodyToText } from "./email-template";
import { emailConfigured, normalizePhone, sendEmail, sendWhatsAppText, type SendResult } from "../channels";
import { findBusinesses, enrich, discoverySource, aiSearchSource, type Enrichment } from "./find";
import { decideReply, draftFollowup, draftOutreach, type LeadFacts } from "./agent";

/**
 * Outreach pipeline: find → draft → (a person approves) → send → AI reads replies → onboard.
 * Safety rules enforced here, whatever the UI or the AI asks for:
 *  - nothing is sent unless a person approved it and the owner has turned sending on;
 *  - sample businesses are never contacted; unsubscribed addresses are never contacted;
 *  - a message is "sent" only after the provider accepted it; otherwise it stays queued or failed.
 */

export type Lead = {
  id: string; created_by: string; workspace?: string; search: string; place_id: string | null; name: string; category: string; industry: string; address: string; area: string;
  phone: string; email: string; website: string; maps_url: string; rating: number | null; reviews: number | null; socials: string; gaps: string;
  score: number; pitch: string; status: string; token: string; demo: number; business_id: string | null; notes: string; last_contact_at: string | null;
  created_at: string; updated_at: string; job_id: string | null; source: string; source_ref: string; country: string; state: string; city: string;
  description: string; research_status: "none" | "queued" | "running" | "done" | "failed"; discovered_at: string | null; whatsapp: string; followups: number;
};
export type Channel = "email" | "manual" | "whatsapp";
export type LeadMessage = {
  id: string; lead_id: string; direction: "out" | "in"; channel: Channel; subject: string; body: string;
  status: "draft" | "approved" | "sent" | "failed" | "received" | "skipped"; intent: string | null; needs_human: number; author: string;
  external_id: string | null; error: string | null; created_at: string; sent_at: string | null; approved_by: string | null; approved_at: string | null;
  opened_at?: string | null; last_opened_at?: string | null; open_count?: number; clicked_at?: string | null; click_count?: number; read_at?: string | null;
  kind: "first" | "followup" | "reply";
};

export const LEAD_STATUSES = ["new", "drafted", "contacted", "replied", "interested", "onboarded", "not_interested", "unsubscribed"] as const;

export const baseUrl = (req: Request) => (env.publicBaseUrl || new URL(req.url).origin).replace(/\/$/, "");
export { emailConfigured };
const stripSample = (n: string) => n.replace(/ \(sample\)$/, "");

export function leadView(l: Lead) {
  return { ...l, socials: parseJson(l.socials, {}), gaps: parseJson<string[]>(l.gaps, []), pitch: parseJson(l.pitch, {}) };
}
export const leadFacts = (l: Lead): LeadFacts => ({
  name: stripSample(l.name), category: l.category, area: l.area, rating: l.rating, reviews: l.reviews, website: l.website, gaps: parseJson<string[]>(l.gaps, []),
});

/* ------------------------------ Suppression ------------------------------- */

export async function isSuppressed(email: string) {
  return Boolean(email && (await get("SELECT email FROM outreach_suppressions WHERE email = ?", email.toLowerCase())));
}
export async function isPhoneSuppressed(phone: string) {
  const p = normalizePhone(phone);
  return Boolean(p && (await get("SELECT address FROM contact_suppressions WHERE channel = 'whatsapp' AND address = ?", p)));
}
export async function suppress(email: string, reason: string) {
  if (email) await run("INSERT INTO outreach_suppressions (email, reason, created_at) VALUES (?, ?, ?) ON CONFLICT (email) DO NOTHING", email.toLowerCase(), reason, now());
}
export async function suppressPhone(phone: string, reason: string) {
  const p = normalizePhone(phone);
  if (p) await run("INSERT INTO contact_suppressions (channel, address, reason, created_at) VALUES ('whatsapp', ?, ?, ?) ON CONFLICT (channel, address) DO NOTHING", p, reason, now());
}
async function setStatus(id: string, status: string, extra: Record<string, unknown> = {}) {
  await update("leads", id, { status, updated_at: now(), ...extra });
}

/* --------------------------------- Find --------------------------------- */

export async function runSearch(userId: string, query: string, location: string, limit: number, workspace = "main") {
  const found = await findBusinesses(query, location, limit);
  const fresh: typeof found = [];
  for (const b of found) if (!(await get("SELECT id FROM leads WHERE workspace = ? AND place_id = ?", workspace, b.place_id))) fresh.push(b);
  let added = 0;
  // Enrich a few at a time: each one may fetch the business's website.
  for (let i = 0; i < fresh.length; i += 5) {
    const batch = fresh.slice(i, i + 5);
    const enriched = await Promise.all(batch.map((b) => enrich(b).catch((): Enrichment => ({ email: "", phone: b.phone, socials: {}, gaps: [], score: 30, siteOk: false, confidence: b.phone ? (aiSearchSource(b.source) ? "search_only" : "listing") : "none", verifiedAt: null }))));
    for (const [k, b] of batch.entries()) {
      const e = enriched[k];
      const t = now();
      await insert("leads", {
        id: uid("ld_"), created_by: userId, workspace, search: `${query} · ${location}`, place_id: b.place_id, name: b.name, category: b.category, industry: b.industry,
        address: b.address, area: b.area, phone: e.phone || b.phone, email: e.email, website: b.website, maps_url: b.maps_url, rating: b.rating, reviews: b.reviews,
        socials: e.socials, gaps: e.gaps, score: e.score, status: (await isSuppressed(e.email)) ? "unsubscribed" : "new", token: crypto.randomBytes(16).toString("base64url"),
        demo: b.demo, source: b.source, source_ref: b.source_url || b.maps_url || b.place_id, description: b.description, city: location, discovered_at: t, created_at: t, updated_at: t,
        source_url: b.source_url || b.maps_url || "", contact_confidence: e.confidence, verified_at: e.verifiedAt,
      });
      added++;
    }
  }
  const source = discoverySource();
  await audit("admin", "leads.search", userId, undefined, { query, location, found: found.length, added, source });
  return { found: found.length, added, skipped: found.length - added, demo: source === "demo", source };
}

/* --------------------------------- Draft -------------------------------- */

export async function draftForLeads(ids: string[]) {
  const leads: Lead[] = [];
  for (const id of ids) {
    const l = await get<Lead>("SELECT * FROM leads WHERE id = ?", id);
    if (l && ["new", "drafted"].includes(l.status)) leads.push(l);
  }
  let drafted = 0;
  const errors: string[] = [];
  for (let i = 0; i < leads.length; i += 4) {
    await Promise.all(leads.slice(i, i + 4).map(async (l) => {
      try {
        const d = await draftOutreach(leadFacts(l));
        await run("DELETE FROM lead_messages WHERE lead_id = ? AND status = 'draft' AND direction = 'out'", l.id);
        await insert("lead_messages", {
          id: uid("lm_"), lead_id: l.id, direction: "out", channel: l.email ? "email" : "manual", subject: d.subject, body: d.body,
          status: "draft", author: d.engine === "ai" ? "ai" : "template", kind: "first", created_at: now(),
        });
        await setStatus(l.id, "drafted", { pitch: { headline: d.sample_headline, tagline: d.sample_tagline } });
        drafted++;
      } catch (e) {
        errors.push(`${l.name}: ${e instanceof Error ? e.message : e}`);
      }
    }));
  }
  return { drafted, errors };
}

/* --------------------------------- Send --------------------------------- */

/** The email's text and HTML. With `trackId` (the message id) the HTML gets open and click tracking. */
export function renderEmail(l: Lead, body: string, base: string, trackId?: string) {
  const unsub = `${base}/u/${l.token}`;
  const main = fillLinks(body, l, base);
  const footer = [env.outreachAddress, `Don't want emails from us? ${unsub}`].filter(Boolean).join("\n");
  const text = `${bodyToText(main)}\n\n—\n${footer}`;
  const plain = `<div style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.6;color:#232825;max-width:640px">${bodyToHtml(main)}<p style="margin-top:28px;padding-top:12px;border-top:1px solid #e5e7eb;font-size:12px;color:#6b706c">${bodyToHtml(footer).replace(/<\/?p[^>]*>/g, "")}</p></div>`;
  const html = trackId && canTrack(base) ? addTracking(plain, base, trackId) : plain;
  return { text, html, plain, oneClick: `${base}/api/public/lead/${l.token}/unsubscribe` };
}

/** Is the WhatsApp 24-hour customer-service window open (they messaged us in the last 24 h)? */
export async function whatsappWindowOpen(leadId: string) {
  const since = new Date(Date.now() - 24 * 3600_000).toISOString();
  return Boolean(await get("SELECT id FROM lead_messages WHERE lead_id = ? AND direction = 'in' AND channel = 'whatsapp' AND created_at >= ?", leadId, since));
}

/** All safety checks, then the channel adapter. Never reports success the provider didn't confirm. */
export async function deliver(l: Lead, m: LeadMessage, base: string): Promise<SendResult> {
  if (l.demo) return { ok: false, error: "Sample business: messages to sample data are never sent" };
  if (m.channel === "manual") return { ok: false, error: "This business has no email: send it yourself and press “I sent it”" };
  if (!(await sendingEnabled())) return { ok: false, held: true, error: "Sending is switched off. It will go out when an owner turns sending on." };
  if (m.channel === "whatsapp") {
    const to = normalizePhone(l.whatsapp || l.phone);
    if (!to) return { ok: false, error: "No WhatsApp number" };
    if (await isPhoneSuppressed(to)) return { ok: false, error: "This number asked not to be contacted" };
    if (!(await whatsappWindowOpen(l.id))) return { ok: false, error: "WhatsApp only allows free replies within 24 hours of their last message. Send it yourself from WhatsApp." };
    return sendWhatsAppText(to, whatsappText(m.body, l, base));
  }
  if (!l.email) return { ok: false, error: "No email address" };
  if (await isSuppressed(l.email)) return { ok: false, error: "Address has unsubscribed" };
  const { text, html, oneClick } = renderEmail(l, m.body, base, m.id);
  return sendEmail({ to: l.email, subject: m.subject, text, html, oneClick });
}

/** First contacts and follow-ups sent today: all workspaces (the shared sender's limit), or one workspace (for display). */
export async function sentToday(ws?: string) {
  const since = new Date(); since.setHours(0, 0, 0, 0);
  const sql = "SELECT COUNT(*) n FROM lead_messages WHERE direction='out' AND status='sent' AND kind != 'reply' AND author != 'ai-reply' AND sent_at >= ?";
  return ws ? count(`${sql} AND lead_id IN (SELECT id FROM leads WHERE workspace = ?)`, since.toISOString(), ws) : count(sql, since.toISOString());
}
/** Approved messages waiting to go out: all workspaces, or one workspace (for display). */
export const queuedCount = (ws?: string) => {
  const sql = "SELECT COUNT(*) n FROM lead_messages WHERE status='approved' AND direction='out' AND channel IN ('email','whatsapp')";
  return ws ? count(`${sql} AND lead_id IN (SELECT id FROM leads WHERE workspace = ?)`, ws) : count(sql);
};

export type SendSummary = { sent: number; failed: number; held: number; waiting: number; limitLeft: number; sendingOn: boolean; note: string };

/** Sends approved messages, oldest first. First contacts and follow-ups count against the daily limit; replies don't. */
export async function sendQueued(base: string, ws?: string): Promise<SendSummary> {
  const sendingOn = await sendingEnabled();
  let limitLeft = Math.max(0, env.outreachDailyLimit - (await sentToday()));
  const queue = await all<LeadMessage>("SELECT * FROM lead_messages WHERE status='approved' AND direction='out' AND channel IN ('email','whatsapp') ORDER BY created_at LIMIT 500");
  // Each signed-up workspace also has its own smaller daily cap (the main team only the shared one).
  const since = new Date(); since.setHours(0, 0, 0, 0);
  const perWs = new Map((await all<{ ws: string; n: number }>(
    "SELECT l.workspace ws, COUNT(*) n FROM lead_messages m JOIN leads l ON l.id = m.lead_id WHERE m.direction='out' AND m.status='sent' AND m.kind != 'reply' AND m.author != 'ai-reply' AND m.sent_at >= ? GROUP BY l.workspace", since.toISOString(),
  )).map((r) => [r.ws, Number(r.n)]));
  let sent = 0, failed = 0, held = 0;
  for (const m of queue) {
    const capped = m.kind !== "reply";
    if (capped && limitLeft <= 0) continue;
    const l = await get<Lead>("SELECT * FROM leads WHERE id = ?", m.lead_id);
    if (!l) continue;
    const ws = l.workspace || "main";
    if (capped && ws !== "main" && (perWs.get(ws) ?? 0) >= env.workspaceDailyLimit) continue;
    const r = await deliver(l, m, base).catch((e): SendResult => ({ ok: false, error: e instanceof Error ? e.message : String(e) }));
    if (r.ok) {
      await update("lead_messages", m.id, { status: "sent", external_id: r.id, sent_at: now(), error: null });
      await setStatus(l.id, ["new", "drafted"].includes(l.status) ? "contacted" : l.status, { last_contact_at: now() });
      if (capped) { limitLeft--; perWs.set(ws, (perWs.get(ws) ?? 0) + 1); }
      sent++;
    } else if (r.held) {
      await update("lead_messages", m.id, { error: r.error });
      held++;
    } else {
      await update("lead_messages", m.id, { status: "failed", error: r.error });
      failed++;
    }
  }
  const waiting = await queuedCount(ws);
  const note = !sendingOn
    ? `Approved. Nothing was sent: sending is switched off. ${waiting} message${waiting === 1 ? "" : "s"} waiting in the queue.`
    : held
      ? `${sent} sent. ${held} waiting: ${emailConfigured() ? "a provider is not set up" : "email service is not set up"}.`
      : `${sent} sent${waiting ? `, ${waiting} waiting for tomorrow's limit` : ""}${failed ? `, ${failed} failed` : ""}.`;
  return { sent, failed, held, waiting, limitLeft, sendingOn, note };
}

export async function approveAndSend(messageIds: string[], base: string, userId: string) {
  const t = now();
  let approved = 0;
  for (const id of messageIds) approved += await run("UPDATE lead_messages SET status='approved', approved_by = ?, approved_at = ?, error = NULL WHERE id = ? AND status IN ('draft','failed') AND direction='out' AND channel IN ('email','whatsapp')", userId, t, id);
  await audit("user", "messages.approve", userId, undefined, { requested: messageIds.length, approved, ids: messageIds.slice(0, 50) });
  const owner = await get<{ workspace: string | null }>("SELECT workspace FROM users WHERE id = ?", userId);
  return { approved, ...(await sendQueued(base, owner?.workspace || "main")) };
}

/** Queues a reply in an existing conversation (approved by `author`) and sends it now if sending is on. */
export async function sendReply(l: Lead, subject: string, body: string, author: string, base: string, channel: Channel = "email", approvedBy: string | null = null) {
  const id = uid("lm_");
  await insert("lead_messages", { id, lead_id: l.id, direction: "out", channel, subject, body, status: "approved", author, kind: "reply", approved_by: approvedBy, approved_at: approvedBy ? now() : null, created_at: now() });
  const m = (await get<LeadMessage>("SELECT * FROM lead_messages WHERE id = ?", id))!;
  const r = await deliver(l, m, base);
  if (r.ok) await update("lead_messages", id, { status: "sent", external_id: r.id, sent_at: now() });
  else if (r.held) await update("lead_messages", id, { error: r.error });
  else await update("lead_messages", id, { status: "failed", error: r.error });
  await update("leads", l.id, { ...(r.ok ? { last_contact_at: now() } : {}), updated_at: now() });
  return r;
}

/* -------------------------------- Replies ------------------------------- */

function stripQuoted(text: string) {
  const lines = text.replace(/\r/g, "").split("\n");
  const out: string[] = [];
  for (const line of lines) {
    if (/^On .+wrote:\s*$/i.test(line.trim()) || /^-{2,}\s*Original Message/i.test(line.trim()) || /^From: /i.test(line.trim())) break;
    if (line.trim().startsWith(">")) continue;
    out.push(line);
  }
  return out.join("\n").trim().slice(0, 6000);
}

/** Auto-sending AI replies is off unless an owner turns it on; otherwise replies wait as drafts. */
export const autoReplyEnabled = () => getSetting<boolean>("auto_reply", false);

export async function handleInbound(lead: Lead, rawText: string, subject: string, base: string, source: "email" | "logged" | "whatsapp") {
  const channel: Channel = source === "whatsapp" ? "whatsapp" : "email";
  const text = stripQuoted(rawText);
  await insert("lead_messages", { id: uid("lm_"), lead_id: lead.id, direction: "in", channel, subject, body: text || rawText.slice(0, 6000), status: "received", author: source === "logged" ? "logged" : "them", kind: "reply", created_at: now() });
  const thread = (await all<LeadMessage>("SELECT * FROM lead_messages WHERE lead_id = ? AND status IN ('sent','received') ORDER BY created_at", lead.id))
    .map((m) => ({ direction: m.direction, body: m.direction === "out" ? m.body.replaceAll("{{SAMPLE_LINK}}", `${base}/s/${lead.token}`) : m.body }));
  const d = await decideReply(leadFacts(lead), thread, `${base}/join/${lead.token}`);
  const reSubject = subject ? (/^re:/i.test(subject) ? subject : `Re: ${subject}`) : `Re: ${env.outreachCompany}`;

  if (d.intent === "unsubscribe") {
    await suppress(lead.email, "Asked by reply");
    if (channel === "whatsapp") await suppressPhone(lead.whatsapp || lead.phone, "Asked by reply");
    await setStatus(lead.id, "unsubscribed");
  } else if (d.intent === "not_interested") {
    await setStatus(lead.id, "not_interested");
  } else if (d.intent !== "auto_reply") {
    if (!["interested", "onboarded"].includes(lead.status)) await setStatus(lead.id, d.intent === "interested" ? "interested" : "replied");
  }
  // A logged reply (they answered by phone/WhatsApp outside the app) is answered by email if we have one.
  const replyChannel: Channel = channel === "whatsapp" ? "whatsapp" : lead.email ? "email" : "manual";
  const silent = d.intent === "auto_reply" || d.intent === "unsubscribe" || d.intent === "not_interested";
  if (!silent && (d.needs_human || !d.reply)) {
    await insert("lead_messages", { id: uid("lm_"), lead_id: lead.id, direction: "out", channel: replyChannel, subject: reSubject, body: d.reply || "", status: "draft", intent: d.intent, needs_human: true, author: d.engine === "ai" ? "ai-reply" : "rules-reply", kind: "reply", error: d.reason, created_at: now() });
  } else if (!silent && d.reply) {
    const auto = (await autoReplyEnabled()) && replyChannel !== "manual" && !(await isSuppressed(lead.email));
    if (auto) await sendReply(lead, reSubject, d.reply, d.engine === "ai" ? "ai-reply" : "rules-reply", base, replyChannel);
    else await insert("lead_messages", { id: uid("lm_"), lead_id: lead.id, direction: "out", channel: replyChannel, subject: reSubject, body: d.reply, status: "draft", intent: d.intent, needs_human: false, author: d.engine === "ai" ? "ai-reply" : "rules-reply", kind: "reply", created_at: now() });
  }
  await audit("agent", "leads.reply", null, lead.id, { intent: d.intent, needs_human: d.needs_human, channel });
  return d;
}

/* ------------------------------- Follow-ups ------------------------------ */

/**
 * Prepares follow-up drafts for businesses we contacted that haven't answered after
 * FOLLOWUP_DAYS. Drafts still need a person's approval before anything is sent.
 */
export async function prepareFollowups() {
  if (!env.followupDays || env.maxFollowups <= 0) return { drafted: 0 };
  const cutoff = new Date(Date.now() - env.followupDays * 864e5).toISOString();
  const leads = await all<Lead>(
    `SELECT * FROM leads WHERE status = 'contacted' AND demo = 0 AND followups < ? AND last_contact_at IS NOT NULL AND last_contact_at < ?
       AND id NOT IN (SELECT lead_id FROM lead_messages WHERE direction = 'in')
       AND id NOT IN (SELECT lead_id FROM lead_messages WHERE direction = 'out' AND status IN ('draft','approved'))
     ORDER BY last_contact_at LIMIT 25`,
    env.maxFollowups, cutoff,
  );
  let drafted = 0;
  for (const l of leads) {
    if (l.email && (await isSuppressed(l.email))) continue;
    const first = await get<LeadMessage>("SELECT * FROM lead_messages WHERE lead_id = ? AND direction = 'out' AND status = 'sent' ORDER BY created_at LIMIT 1", l.id);
    const d = await draftFollowup(leadFacts(l), first?.subject || "");
    await insert("lead_messages", { id: uid("lm_"), lead_id: l.id, direction: "out", channel: first?.channel === "whatsapp" ? "whatsapp" : l.email ? "email" : "manual", subject: d.subject, body: d.body, status: "draft", author: "template", kind: "followup", created_at: now() });
    await update("leads", l.id, { followups: Number(l.followups || 0) + 1, updated_at: now() });
    drafted++;
  }
  if (drafted) await audit("system", "followups.drafted", null, undefined, { drafted });
  return { drafted };
}

/* --------------------------------- Lookup -------------------------------- */

export function leadByEmail(email: string) {
  return get<Lead>("SELECT * FROM leads WHERE email = ? ORDER BY updated_at DESC LIMIT 1", email.toLowerCase());
}
export async function leadByPhone(phone: string) {
  const p = normalizePhone(phone);
  if (!p) return undefined;
  const tail = p.slice(-10);
  const rows = await all<Lead>("SELECT * FROM leads WHERE phone LIKE ? OR whatsapp LIKE ? ORDER BY updated_at DESC LIMIT 20", `%${tail.slice(-4)}%`, `%${tail.slice(-4)}%`);
  return rows.find((l) => normalizePhone(l.whatsapp || "").endsWith(tail) || normalizePhone(l.phone || "").endsWith(tail));
}
export const leadByToken = async (token: string) => (token ? get<Lead>("SELECT * FROM leads WHERE token = ?", token) : undefined);
