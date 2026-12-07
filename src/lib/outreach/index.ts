import crypto from "node:crypto";
import { env } from "../config";
import { all, audit, get, insert, now, parseJson, run, uid, update } from "../db";
import { findBusinesses, enrich } from "./find";
import { decideReply, draftOutreach, type LeadFacts } from "./agent";

/** Outreach pipeline: find → draft → (admin approves batch) → send → AI handles replies → onboard. */

export type Lead = {
  id: string; created_by: string; search: string; place_id: string | null; name: string; category: string; industry: string; address: string; area: string;
  phone: string; email: string; website: string; maps_url: string; rating: number | null; reviews: number | null; socials: string; gaps: string;
  score: number; pitch: string; status: string; token: string; demo: number; business_id: string | null; notes: string; last_contact_at: string | null;
  created_at: string; updated_at: string; job_id: string | null; source: string; source_ref: string; country: string; state: string; city: string;
  description: string; research_status: "none" | "queued" | "running" | "done" | "failed"; discovered_at: string | null;
};
export type LeadMessage = {
  id: string; lead_id: string; direction: "out" | "in"; channel: "email" | "manual"; subject: string; body: string;
  status: "draft" | "approved" | "sent" | "failed" | "received" | "skipped"; intent: string | null; needs_human: number; author: string;
  external_id: string | null; error: string | null; created_at: string; sent_at: string | null;
};

export const LEAD_STATUSES = ["new", "drafted", "contacted", "replied", "interested", "onboarded", "not_interested", "unsubscribed"] as const;

export const baseUrl = (req: Request) => (env.publicBaseUrl || new URL(req.url).origin).replace(/\/$/, "");
export const emailConfigured = () => Boolean(env.resendKey && env.outreachFrom);
const stripSample = (n: string) => n.replace(/ \(sample\)$/, "");

export function leadView(l: Lead) {
  return { ...l, socials: parseJson(l.socials, {}), gaps: parseJson<string[]>(l.gaps, []), pitch: parseJson(l.pitch, {}) };
}
export const leadFacts = (l: Lead): LeadFacts => ({
  name: stripSample(l.name), category: l.category, area: l.area, rating: l.rating, reviews: l.reviews, website: l.website, gaps: parseJson<string[]>(l.gaps, []),
});
export const isSuppressed = (email: string) => Boolean(email && get("SELECT email FROM outreach_suppressions WHERE email = ?", email.toLowerCase()));
export function suppress(email: string, reason: string) {
  if (email) run("INSERT OR IGNORE INTO outreach_suppressions (email, reason, created_at) VALUES (?, ?, ?)", email.toLowerCase(), reason, now());
}
function setStatus(id: string, status: string, extra: Record<string, unknown> = {}) {
  update("leads", id, { status, updated_at: now(), ...extra });
}

/* --------------------------------- Find --------------------------------- */

export async function runSearch(userId: string, query: string, location: string, limit: number) {
  const found = await findBusinesses(query, location, limit);
  const fresh = found.filter((b) => !get("SELECT id FROM leads WHERE place_id = ?", b.place_id));
  let added = 0;
  // Enrich a few at a time: each one may fetch the business's website.
  for (let i = 0; i < fresh.length; i += 5) {
    const batch = fresh.slice(i, i + 5);
    const enriched = await Promise.all(batch.map((b) => enrich(b).catch(() => ({ email: "", socials: {}, gaps: [], score: 30 }))));
    batch.forEach((b, k) => {
      const e = enriched[k];
      const t = now();
      insert("leads", {
        id: uid("ld_"), created_by: userId, search: `${query} · ${location}`, place_id: b.place_id, name: b.name, category: b.category, industry: b.industry,
        address: b.address, area: b.area, phone: b.phone, email: e.email, website: b.website, maps_url: b.maps_url, rating: b.rating, reviews: b.reviews,
        socials: e.socials, gaps: e.gaps, score: e.score, status: isSuppressed(e.email) ? "unsubscribed" : "new", token: crypto.randomBytes(16).toString("base64url"),
        demo: b.demo, source: b.source, source_ref: b.maps_url || b.place_id, description: b.description, city: location, discovered_at: t, created_at: t, updated_at: t,
      });
      added++;
    });
  }
  audit("admin", "leads.search", userId, undefined, { query, location, found: found.length, added, demo: !env.placesKey });
  return { found: found.length, added, skipped: found.length - added, demo: !env.placesKey };
}

/* --------------------------------- Draft -------------------------------- */

export async function draftForLeads(ids: string[]) {
  const leads = ids.map((id) => get<Lead>("SELECT * FROM leads WHERE id = ?", id)).filter((l): l is Lead => Boolean(l && ["new", "drafted"].includes(l.status)));
  let drafted = 0;
  const errors: string[] = [];
  for (let i = 0; i < leads.length; i += 4) {
    await Promise.all(leads.slice(i, i + 4).map(async (l) => {
      try {
        const d = await draftOutreach(leadFacts(l));
        run("DELETE FROM lead_messages WHERE lead_id = ? AND status = 'draft' AND direction = 'out'", l.id);
        insert("lead_messages", {
          id: uid("lm_"), lead_id: l.id, direction: "out", channel: l.email ? "email" : "manual", subject: d.subject, body: d.body,
          status: "draft", author: "ai", created_at: now(),
        });
        setStatus(l.id, "drafted", { pitch: { headline: d.sample_headline, tagline: d.sample_tagline } });
        drafted++;
      } catch (e) {
        errors.push(`${l.name}: ${e instanceof Error ? e.message : e}`);
      }
    }));
  }
  return { drafted, errors };
}

/* --------------------------------- Send --------------------------------- */

export function renderEmail(l: Lead, body: string, base: string) {
  const sample = `${base}/s/${l.token}`;
  const unsub = `${base}/u/${l.token}`;
  const main = body.replaceAll("{{SAMPLE_LINK}}", sample);
  const footer = [
    "—",
    `Mitra · AI assistant at ${env.outreachCompany}`,
    "A person from our team reads every conversation.",
    env.outreachAddress,
    `Don't want emails from us? ${unsub}`,
  ].filter(Boolean).join("\n");
  const text = `${main}\n\n${footer}`;
  const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const linkify = (s: string) => esc(s).replace(/(https?:\/\/[^\s<]+)/g, '<a href="$1">$1</a>').replace(/\n/g, "<br>");
  const html = `<div style="font-family:Arial,sans-serif;font-size:15px;line-height:1.55;color:#232825">${linkify(main)}<p style="margin-top:24px;font-size:12px;color:#6b706c">${linkify(footer)}</p></div>`;
  return { text, html, oneClick: `${base}/api/public/lead/${l.token}/unsubscribe` };
}

async function deliver(l: Lead, m: LeadMessage, base: string): Promise<{ ok: boolean; id?: string; error?: string }> {
  if (!l.email) return { ok: false, error: "No email address" };
  if (isSuppressed(l.email)) return { ok: false, error: "Address has unsubscribed" };
  const { text, html, oneClick } = renderEmail(l, m.body, base);
  if (!emailConfigured() || l.demo) return { ok: true, id: "simulated" }; // demo: nothing leaves the server
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${env.resendKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from: env.outreachFrom, to: [l.email], subject: m.subject, text, html,
      ...(env.outreachReplyTo ? { reply_to: env.outreachReplyTo } : {}),
      headers: { "List-Unsubscribe": `<${oneClick}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" },
    }),
  });
  const json = (await res.json().catch(() => ({}))) as { id?: string; message?: string };
  return res.ok ? { ok: true, id: json.id } : { ok: false, error: json.message || `Email service error ${res.status}` };
}

export function sentToday() {
  const since = new Date(); since.setHours(0, 0, 0, 0);
  return get<{ n: number }>("SELECT COUNT(*) n FROM lead_messages m JOIN leads l ON l.id = m.lead_id WHERE m.direction='out' AND m.status='sent' AND m.author != 'ai-reply' AND m.sent_at >= ?", since.toISOString())?.n ?? 0;
}

/** Sends approved first-contact emails, oldest first, within the daily limit. */
export async function sendQueued(base: string) {
  const remaining = Math.max(0, env.outreachDailyLimit - sentToday());
  const queue = all<LeadMessage & { lead_status: string }>(
    "SELECT m.*, l.status lead_status FROM lead_messages m JOIN leads l ON l.id = m.lead_id WHERE m.status='approved' AND m.direction='out' AND m.channel='email' ORDER BY m.created_at LIMIT ?", remaining,
  );
  let sent = 0, failed = 0;
  for (const m of queue) {
    const l = get<Lead>("SELECT * FROM leads WHERE id = ?", m.lead_id)!;
    const r = await deliver(l, m, base).catch((e) => ({ ok: false, error: String(e) }) as { ok: boolean; id?: string; error?: string });
    if (r.ok) {
      update("lead_messages", m.id, { status: "sent", external_id: r.id ?? null, sent_at: now(), error: null });
      if (["new", "drafted"].includes(l.status)) setStatus(l.id, "contacted", { last_contact_at: now() });
      else setStatus(l.id, l.status, { last_contact_at: now() });
      sent++;
    } else {
      update("lead_messages", m.id, { status: "failed", error: r.error ?? "Failed" });
      failed++;
    }
  }
  const waiting = get<{ n: number }>("SELECT COUNT(*) n FROM lead_messages WHERE status='approved' AND direction='out' AND channel='email'")?.n ?? 0;
  return { sent, failed, waiting, limitLeft: Math.max(0, remaining - sent) };
}

export async function approveAndSend(messageIds: string[], base: string, userId: string) {
  for (const id of messageIds) run("UPDATE lead_messages SET status='approved' WHERE id = ? AND status IN ('draft','failed') AND direction='out'", id);
  audit("admin", "leads.approve", userId, undefined, { count: messageIds.length });
  return sendQueued(base);
}

/** Sends one reply immediately (replies to people who wrote to us are not limited by the daily cap). */
export async function sendReply(l: Lead, subject: string, body: string, author: string, base: string) {
  const id = uid("lm_");
  insert("lead_messages", { id, lead_id: l.id, direction: "out", channel: "email", subject, body, status: "approved", author, created_at: now() });
  const m = get<LeadMessage>("SELECT * FROM lead_messages WHERE id = ?", id)!;
  const r = await deliver(l, m, base);
  update("lead_messages", id, r.ok ? { status: "sent", external_id: r.id ?? null, sent_at: now() } : { status: "failed", error: r.error ?? "Failed" });
  update("leads", l.id, { last_contact_at: now(), updated_at: now() });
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

export async function handleInbound(lead: Lead, rawText: string, subject: string, base: string, source: "email" | "logged") {
  const text = stripQuoted(rawText);
  insert("lead_messages", { id: uid("lm_"), lead_id: lead.id, direction: "in", channel: "email", subject, body: text || rawText.slice(0, 6000), status: "received", author: source === "email" ? "them" : "logged", created_at: now() });
  const thread = all<LeadMessage>("SELECT * FROM lead_messages WHERE lead_id = ? AND status IN ('sent','received') ORDER BY created_at", lead.id).map((m) => ({ direction: m.direction, body: m.direction === "out" ? m.body.replaceAll("{{SAMPLE_LINK}}", `${base}/s/${lead.token}`) : m.body }));
  const d = await decideReply(leadFacts(lead), thread, `${base}/join/${lead.token}`);
  const reSubject = subject ? (/^re:/i.test(subject) ? subject : `Re: ${subject}`) : `Re: ${env.outreachCompany}`;

  if (d.intent === "unsubscribe") {
    suppress(lead.email, "Asked by reply");
    setStatus(lead.id, "unsubscribed");
  } else if (d.intent === "not_interested") {
    setStatus(lead.id, "not_interested");
  } else if (d.intent !== "auto_reply") {
    if (!["interested", "onboarded"].includes(lead.status)) setStatus(lead.id, d.intent === "interested" ? "interested" : "replied");
  }

  if (d.needs_human || (d.intent !== "auto_reply" && d.intent !== "unsubscribe" && d.intent !== "not_interested" && !d.reply)) {
    insert("lead_messages", { id: uid("lm_"), lead_id: lead.id, direction: "out", channel: "email", subject: reSubject, body: d.reply || "", status: "draft", intent: d.intent, needs_human: true, author: "ai-reply", error: d.reason, created_at: now() });
  } else if (d.reply && lead.email && !isSuppressed(lead.email)) {
    await sendReply(lead, reSubject, d.reply, "ai-reply", base);
  }
  audit("agent", "leads.reply", null, lead.id, { intent: d.intent, needs_human: d.needs_human });
  return d;
}

export function leadByEmail(email: string) {
  return get<Lead>("SELECT * FROM leads WHERE email = ? ORDER BY updated_at DESC LIMIT 1", email.toLowerCase());
}
export const leadByToken = (token: string) => (token ? get<Lead>("SELECT * FROM leads WHERE token = ?", token) : undefined);
