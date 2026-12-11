import { ImapFlow } from "imapflow";
import { simpleParser } from "mailparser";
import { gmailScript, gmailScriptConfigured } from "./channels";
import { env } from "./config";
import { count, getSetting, setSetting } from "./db";
import { handleInbound, leadByEmail } from "./outreach";

/**
 * Replies by email reach the app by reading the reply mailbox over IMAP (free; Gmail needs an app
 * password). Only messages from an email address of a business in Vendors are taken: everything
 * else in the mailbox is left alone, and nothing is marked read, moved or deleted.
 */
export const imapConfigured = () => Boolean(env.imapUser && env.imapPass);
export const inboxConfigured = () => gmailScriptConfigured() || imapConfigured();

type State = { validity: string; lastUid: number; checkedAt: string; error?: string; added?: number; since?: number; seen?: string[] };
const KEY = "inbox_state";
export const inboxState = () => getSetting<State | null>(KEY, null);

let running: Promise<InboxResult> | null = null;
export type InboxResult = { ok: boolean; skipped?: string; added: number; error?: string };

/** Checks for new replies. At most once a minute unless `force`; never two checks at once. */
export function checkInbox(base: string, force = false): Promise<InboxResult> {
  if (!inboxConfigured()) return Promise.resolve({ ok: false, skipped: "not set up", added: 0 });
  if (running) return running;
  running = run(base, force).finally(() => { running = null; });
  return running;
}

async function run(base: string, force: boolean): Promise<InboxResult> {
  const st = await inboxState();
  if (!force && st && Date.now() - Date.parse(st.checkedAt) < 60_000) return { ok: true, skipped: "checked recently", added: 0 };
  if (gmailScriptConfigured()) return viaScript(base, st);
  const client = new ImapFlow({ host: env.imapHost, port: 993, secure: true, auth: { user: env.imapUser, pass: env.imapPass }, logger: false, socketTimeout: 30_000 });
  let added = 0;
  try {
    await client.connect();
    const box = await client.mailboxOpen("INBOX", { readOnly: true });
    const validity = String(box.uidValidity);
    let lastUid = st && st.validity === validity ? st.lastUid : 0;
    // First check: look back 7 days. After that: only mail that arrived since the last check.
    const query = lastUid ? { uid: `${lastUid + 1}:*` } : { since: new Date(Date.now() - 7 * 86400e3) };
    const found: { uid: number; from: string }[] = [];
    for await (const m of client.fetch(query, { uid: true, envelope: true }, { uid: true })) {
      if (m.uid <= lastUid) continue; // "N:*" always returns the newest message, even if old
      found.push({ uid: m.uid, from: (m.envelope?.from?.[0]?.address || "").toLowerCase() });
    }
    const me = env.imapUser.toLowerCase();
    for (const f of found.sort((a, b) => a.uid - b.uid)) {
      lastUid = Math.max(lastUid, f.uid);
      if (!f.from || f.from === me) continue;
      const lead = await leadByEmail(f.from);
      if (!lead) continue;
      const msg = await client.fetchOne(String(f.uid), { source: true }, { uid: true });
      if (!msg || !msg.source) continue;
      const mail = await simpleParser(msg.source);
      const text = (mail.text || (typeof mail.html === "string" ? mail.html.replace(/<[^>]+>/g, " ") : "")).trim();
      if (!text) continue;
      await handleInbound(lead, text, mail.subject || "", base, "email");
      added++;
    }
    await setSetting(KEY, { validity, lastUid, checkedAt: new Date().toISOString(), added } satisfies State);
    return { ok: true, added };
  } catch (e) {
    const x = e as { message?: string; responseText?: string; authenticationFailed?: boolean };
    const raw = `${x.message || String(e)} ${x.responseText || ""}`.trim();
    const error = x.authenticationFailed || /auth|credentials|login|password/i.test(raw) ? "The mailbox refused the login: check IMAP_USER and the app password (IMAP_PASS)" : `Couldn't read the mailbox: ${raw.slice(0, 160)}`;
    await setSetting(KEY, { validity: st?.validity || "", lastUid: st?.lastUid || 0, checkedAt: new Date().toISOString(), error } satisfies State);
    return { ok: false, added, error };
  } finally {
    await client.logout().catch(() => undefined);
  }
}

/** Replies through the Gmail Apps Script helper (HTTPS): messages newer than the last one seen. */
async function viaScript(base: string, st: State | null): Promise<InboxResult> {
  const since = st?.since || Date.now() - 7 * 86400e3;
  const seen = new Set(st?.seen || []);
  let added = 0;
  try {
    const r = await gmailScript<{ messages?: { id: string; from: string; subject: string; text: string; at: number }[] }>("replies", { since }, 60000);
    if (!r.ok) throw new Error(r.error || "the Gmail helper said no");
    const me = (env.outreachFrom.match(/[^<\s]+@[^>\s]+/)?.[0] || "").toLowerCase();
    let newest = since;
    for (const m of (r.messages || []).sort((a, b) => a.at - b.at)) {
      newest = Math.max(newest, m.at);
      if (seen.has(m.id)) continue;
      seen.add(m.id);
      const from = (m.from.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i)?.[0] || "").toLowerCase();
      if (!from || from === me || !m.text.trim()) continue;
      const lead = await leadByEmail(from);
      if (!lead) continue;
      await handleInbound(lead, m.text, m.subject || "", base, "email");
      added++;
    }
    await setSetting(KEY, { validity: "gmail-script", lastUid: 0, since: newest, seen: [...seen].slice(-300), checkedAt: new Date().toISOString(), added } satisfies State);
    return { ok: true, added };
  } catch (e) {
    const error = `Couldn't read replies: ${(e instanceof Error ? e.message : String(e)).slice(0, 160)}`;
    await setSetting(KEY, { ...(st || { validity: "", lastUid: 0 }), checkedAt: new Date().toISOString(), error } satisfies State);
    return { ok: false, added, error };
  }
}

/** Businesses with replies nobody in the team has opened yet (the Inbox badge). */
export const unreadCount = (ws: string) =>
  count("SELECT COUNT(DISTINCT m.lead_id) n FROM lead_messages m JOIN leads l ON l.id = m.lead_id WHERE l.workspace = ? AND m.direction = 'in' AND m.read_at IS NULL", ws);
