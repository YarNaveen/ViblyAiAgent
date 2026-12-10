import crypto from "node:crypto";
import { testModeOn } from "./flags";
import { env } from "./config";
import { recordCost } from "./costs";

/**
 * Channel adapters. Each returns exactly what the provider reported — a message is only ever
 * marked "sent" after the provider accepted it. With no provider configured nothing leaves the
 * server and the result says so (`held`), so the UI can never show a fake "sent".
 */
export type SendResult = { ok: true; id: string } | { ok: false; held?: boolean; error: string };

/* ---------------------------------- Email --------------------------------- */

export const smtpConfigured = () => Boolean(env.smtpUser && env.smtpPass);
/** With SMTP_USER set, Gmail is the email route and needs its app password; Resend is not used. */
/** Gmail via the Apps Script helper: first choice when set (best delivery for one-to-one emails). */
export const gmailScriptConfigured = () => Boolean(env.gmailScriptUrl && env.gmailScriptSecret);
export const brevoConfigured = () => Boolean(env.brevoKey && (env.outreachFrom || env.smtpUser));
/** Brevo first (HTTPS, works on hosts that block mail ports), then Gmail SMTP, then Resend. */
export const emailConfigured = () => gmailScriptConfigured() || brevoConfigured() || (env.smtpUser ? smtpConfigured() : Boolean(env.resendKey && env.outreachFrom));
export const emailRoute = () => (gmailScriptConfigured() ? "Gmail (your account, via Apps Script)" : brevoConfigured() ? "Brevo" : smtpConfigured() ? "Gmail" : emailConfigured() ? "Resend" : "");

/** "Name <a@b.c>" or "a@b.c" → Brevo's { name, email }. */
function sender(from: string) {
  const m = from.match(/^\s*(.*?)\s*<([^>]+)>\s*$/);
  return m ? { name: m[1] || env.outreachCompany, email: m[2] } : { name: env.outreachCompany, email: from.trim() };
}

/** Calls the Apps Script helper. Google answers a POST with a redirect to the result, which fetch follows. */
export async function gmailScript<T>(action: string, data: Record<string, unknown> = {}, timeout = 30000): Promise<T & { ok: boolean; error?: string }> {
  const res = await fetch(env.gmailScriptUrl, {
    method: "POST", headers: { "Content-Type": "application/json" }, redirect: "follow",
    body: JSON.stringify({ ...data, action, secret: env.gmailScriptSecret }), signal: AbortSignal.timeout(timeout),
  });
  const text = await res.text();
  try { return JSON.parse(text) as T & { ok: boolean; error?: string }; }
  catch { return { ok: false, error: res.ok ? "The Gmail helper answered with a web page: check that the deployment's access is \"Anyone\"" : `Gmail helper HTTP ${res.status}` } as T & { ok: boolean; error?: string }; }
}

async function sendGmailScript(m: { to: string; subject: string; text: string; html: string; replyTo?: string }): Promise<SendResult> {
  try {
    const r = await gmailScript<{ id?: string }>("send", { to: m.to, subject: m.subject, text: m.text, html: m.html, name: sender(env.outreachFrom || env.imapUser).name, replyTo: m.replyTo || env.outreachReplyTo || undefined });
    if (r.ok && r.id) { await recordCost("gmail", "emails", 1, 0, { ref: r.id }); return { ok: true, id: r.id }; }
    return { ok: false, error: `Gmail: ${r.error || "not sent"}` };
  } catch (e) {
    return { ok: false, error: `Gmail helper: ${e instanceof Error ? e.message : String(e)}` };
  }
}

async function sendBrevo(m: { to: string; subject: string; text: string; html: string; oneClick?: string; replyTo?: string }): Promise<SendResult> {
  const reply = m.replyTo || env.outreachReplyTo;
  const res = await fetch("https://api.brevo.com/v3/smtp/email", {
    method: "POST",
    headers: { "api-key": env.brevoKey, "Content-Type": "application/json", accept: "application/json" },
    body: JSON.stringify({
      sender: sender(env.outreachFrom || env.smtpUser), to: [{ email: m.to }], subject: m.subject, textContent: m.text, htmlContent: m.html,
      ...(reply ? { replyTo: { email: reply } } : {}),
      ...(m.oneClick ? { headers: { "List-Unsubscribe": `<${m.oneClick}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" } } : {}),
    }),
    signal: AbortSignal.timeout(20000),
  });
  const json = (await res.json().catch(() => ({}))) as { messageId?: string; message?: string };
  if (res.ok && json.messageId) await recordCost("brevo", "emails", 1, 0, { ref: json.messageId });
  return res.ok && json.messageId ? { ok: true, id: json.messageId } : { ok: false, error: json.message ? `Brevo: ${json.message}` : `Brevo error ${res.status}` };
}

/** In test mode the real recipient is replaced by the test address (and named in the subject). */
export function testRoute(to: string, subject: string, test = env.testMode) {
  if (!test) return { to, subject };
  if (!env.testEmail) return null;
  return { to: env.testEmail, subject: `[TEST → ${to}] ${subject}` };
}

async function sendSmtp(m: { to: string; subject: string; text: string; html: string; oneClick?: string; replyTo?: string }): Promise<SendResult> {
  const nodemailer = (await import("nodemailer")).default;
  const t = nodemailer.createTransport({ host: env.smtpHost, port: env.smtpPort, secure: env.smtpPort === 465, auth: { user: env.smtpUser, pass: env.smtpPass } });
  try {
    const info = await t.sendMail({
      from: env.outreachFrom || env.smtpUser, to: m.to, subject: m.subject, text: m.text, html: m.html,
      replyTo: m.replyTo || env.outreachReplyTo || undefined,
      ...(m.oneClick ? { headers: { "List-Unsubscribe": `<${m.oneClick}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" } } : {}),
    });
    const accepted = (info.accepted || []).length > 0;
    if (accepted) await recordCost("gmail", "emails", 1, 0, { ref: info.messageId });
    return accepted ? { ok: true, id: info.messageId } : { ok: false, error: "Gmail did not accept the message" };
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    return { ok: false, error: /Invalid login|BadCredentials|535/i.test(msg) ? "Gmail refused the login: check SMTP_USER and the app password (SMTP_PASS)" : `Gmail error: ${msg.slice(0, 200)}` };
  }
}

/** `system` = an email to our own team (sign-in links), never routed by test mode. */
export async function sendEmail(input: { to: string; subject: string; text: string; html: string; oneClick?: string; replyTo?: string; system?: boolean }): Promise<SendResult> {
  if (!emailConfigured()) return { ok: false, held: true, error: "Email not set up (add GMAIL_SCRIPT_URL and GMAIL_SCRIPT_SECRET, or BREVO_API_KEY)" };
  const routed = input.system ? { to: input.to, subject: input.subject } : testRoute(input.to, input.subject, await testModeOn());
  if (!routed) return { ok: false, held: true, error: "Test mode is on but OUTREACH_TEST_EMAIL is empty" };
  const m = { ...input, ...routed };
  if (gmailScriptConfigured()) return sendGmailScript(m);
  if (brevoConfigured()) return sendBrevo(m);
  if (smtpConfigured()) return sendSmtp(m);
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${env.resendKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from: env.outreachFrom, to: [m.to], subject: m.subject, text: m.text, html: m.html,
      ...(m.replyTo || env.outreachReplyTo ? { reply_to: m.replyTo || env.outreachReplyTo } : {}),
      ...(m.oneClick ? { headers: { "List-Unsubscribe": `<${m.oneClick}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" } } : {}),
    }),
    signal: AbortSignal.timeout(20000),
  });
  const json = (await res.json().catch(() => ({}))) as { id?: string; message?: string };
  // Resend's free plan: 100 emails/day, 3,000/month at no charge.
  if (res.ok) await recordCost("resend", "emails", 1, 0, { ref: json.id });
  return res.ok && json.id ? { ok: true, id: json.id } : { ok: false, error: json.message || `Email service error ${res.status}` };
}

/* -------------------------------- WhatsApp -------------------------------- */

/** Official WhatsApp Cloud API only (never WhatsApp Web automation). */
export const whatsappConfigured = () => Boolean(env.whatsappToken && env.whatsappPhoneId);
/** Free click-to-chat link (the business messages us first, which opens a free service window). */
export const waLink = (number: string, text = "") => (number ? `https://wa.me/${number.replace(/[^\d]/g, "")}${text ? `?text=${encodeURIComponent(text)}` : ""}` : "");
export const normalizePhone = (p: string) => {
  // "00" international prefix and a trunk "0" (as in 080… or 098…) are not part of the number.
  const d = (p || "").replace(/[^\d]/g, "").replace(/^0+/, "");
  if (d.length === 10) return `91${d}`; // Indian number without country code
  return d.length >= 11 && d.length <= 15 ? d : "";
};

/**
 * Free-form text, allowed only inside the 24-hour customer-service window that opens when the
 * business messages us (service messages: 1,000 free per number per month).
 */
/** In test mode WhatsApp goes to the test number instead of the business. */
export const testPhoneRoute = (to: string, test = env.testMode) => (test ? normalizePhone(env.testPhone) : to);

export async function sendWhatsAppText(realTo: string, body: string): Promise<SendResult> {
  if (!whatsappConfigured()) return { ok: false, held: true, error: "WhatsApp Cloud API not set up" };
  const to = testPhoneRoute(realTo, await testModeOn());
  if (!to) return { ok: false, held: true, error: "Test mode is on but OUTREACH_TEST_PHONE is empty" };
  const res = await fetch(`https://graph.facebook.com/v21.0/${env.whatsappPhoneId}/messages`, {
    method: "POST",
    headers: { Authorization: `Bearer ${env.whatsappToken}`, "Content-Type": "application/json" },
    body: JSON.stringify({ messaging_product: "whatsapp", recipient_type: "individual", to, type: "text", text: { preview_url: true, body: body.slice(0, 4000) } }),
    signal: AbortSignal.timeout(20000),
  });
  const json = (await res.json().catch(() => ({}))) as { messages?: { id: string }[]; error?: { message?: string } };
  const id = json.messages?.[0]?.id;
  if (res.ok && id) await recordCost("whatsapp", "service_messages", 1, 0, { ref: id, estimated: true });
  return res.ok && id ? { ok: true, id } : { ok: false, error: json.error?.message || `WhatsApp error ${res.status}` };
}

/** Verifies Meta's X-Hub-Signature-256 header (HMAC-SHA256 of the raw body with the app secret). */
export function verifyMetaSignature(raw: string, header: string | null, secret = env.whatsappAppSecret) {
  if (!secret || !header?.startsWith("sha256=")) return false;
  const expected = crypto.createHmac("sha256", secret).update(raw).digest("hex");
  const got = header.slice(7);
  return got.length === expected.length && crypto.timingSafeEqual(Buffer.from(got), Buffer.from(expected));
}
