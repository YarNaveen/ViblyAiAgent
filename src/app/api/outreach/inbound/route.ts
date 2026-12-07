import { open, HttpError } from "@/lib/api";
import { env } from "@/lib/config";
import { audit } from "@/lib/db";
import { baseUrl, handleInbound, leadByEmail } from "@/lib/outreach";

/**
 * Inbound email webhook. Point your email provider's inbound route here:
 *   POST {PUBLIC_BASE_URL}/api/outreach/inbound?secret=INBOUND_EMAIL_SECRET
 * Accepts JSON ({from, subject, text}) or form posts (SendGrid Inbound Parse: from/subject/text,
 * Mailgun routes: sender/subject/stripped-text). Replies are matched to leads by sender email.
 */
export const POST = open(async (req) => {
  const u = new URL(req.url);
  if (!env.inboundSecret || u.searchParams.get("secret") !== env.inboundSecret) throw new HttpError(401, "Unauthorized");
  let f: Record<string, unknown> = {};
  const type = req.headers.get("content-type") || "";
  if (type.includes("application/json")) {
    const j = (await req.json().catch(() => ({}))) as Record<string, unknown>;
    f = (j.data && typeof j.data === "object" ? j.data : j) as Record<string, unknown>;
  } else {
    const form = await req.formData();
    form.forEach((v, k) => { if (typeof v === "string") f[k] = v; });
  }
  const s = (k: string) => (typeof f[k] === "string" ? (f[k] as string) : "");
  const fromRaw = s("from") || s("sender") || s("From");
  const email = (fromRaw.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i)?.[0] || "").toLowerCase();
  const text = s("stripped-text") || s("text") || s("body-plain") || s("plain") || s("TextBody") || s("html").replace(/<[^>]+>/g, " ");
  const lead = email ? leadByEmail(email) : undefined;
  if (!lead || !text.trim()) {
    audit("system", "leads.inbound.unmatched", null, undefined, { from: email, subject: s("subject") });
    return { ok: true, matched: false };
  }
  const d = await handleInbound(lead, text, s("subject") || s("Subject"), baseUrl(req), "email");
  return { ok: true, matched: true, intent: d.intent };
});
