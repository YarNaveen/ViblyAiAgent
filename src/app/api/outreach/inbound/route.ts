import crypto from "node:crypto";
import { open, HttpError } from "@/lib/api";
import { env } from "@/lib/config";
import { audit } from "@/lib/db";
import { clientIp, hit } from "@/lib/rate-limit";
import { baseUrl, handleInbound, leadByEmail } from "@/lib/outreach";

/**
 * Inbound email webhook. Two ways to authenticate (either is enough):
 *  - Signed (preferred): Resend/Svix headers svix-id, svix-timestamp, svix-signature checked with
 *    RESEND_WEBHOOK_SECRET ("whsec_…").
 *  - Shared secret: POST {PUBLIC_BASE_URL}/api/outreach/inbound with header
 *    "x-inbound-secret: INBOUND_EMAIL_SECRET" (or ?secret=… for providers that can't send headers).
 * Accepts JSON ({from, subject, text}) or form posts (SendGrid Inbound Parse, Mailgun routes).
 * Replies are matched to leads by sender email. Message text is treated as untrusted data.
 */
function svixValid(raw: string, req: Request) {
  const secret = env.resendWebhookSecret;
  const id = req.headers.get("svix-id"), ts = req.headers.get("svix-timestamp"), sig = req.headers.get("svix-signature");
  if (!secret || !id || !ts || !sig) return false;
  if (Math.abs(Date.now() / 1000 - Number(ts)) > 300) return false;
  const key = Buffer.from(secret.replace(/^whsec_/, ""), "base64");
  const expected = crypto.createHmac("sha256", key).update(`${id}.${ts}.${raw}`).digest("base64");
  return sig.split(" ").some((s) => {
    const v = s.split(",")[1] || "";
    return v.length === expected.length && crypto.timingSafeEqual(Buffer.from(v), Buffer.from(expected));
  });
}
const same = (a: string, b: string) => a.length === b.length && crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b));

export const POST = open(async (req) => {
  if (!(await hit(`inbound:${clientIp(req)}`, 300, 3600))) throw new HttpError(429, "Too many requests");
  const raw = await req.text();
  const given = req.headers.get("x-inbound-secret") || new URL(req.url).searchParams.get("secret") || "";
  const authorised = svixValid(raw, req) || Boolean(env.inboundSecret && given && same(given, env.inboundSecret));
  if (!authorised) throw new HttpError(401, "Unauthorized");

  let f: Record<string, unknown> = {};
  const type = req.headers.get("content-type") || "";
  if (type.includes("application/json")) {
    const j = (() => { try { return JSON.parse(raw) as Record<string, unknown>; } catch { return {}; } })();
    f = (j.data && typeof j.data === "object" ? j.data : j) as Record<string, unknown>;
  } else {
    new URLSearchParams(raw).forEach((v, k) => { f[k] = v; });
  }
  const s = (k: string) => (typeof f[k] === "string" ? (f[k] as string) : "");
  const fromRaw = s("from") || s("sender") || s("From");
  const email = (fromRaw.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i)?.[0] || "").toLowerCase();
  const text = s("stripped-text") || s("text") || s("body-plain") || s("plain") || s("TextBody") || s("html").replace(/<[^>]+>/g, " ");
  const lead = email ? await leadByEmail(email) : undefined;
  if (!lead || !text.trim()) {
    await audit("system", "leads.inbound.unmatched", null, undefined, { from: email, subject: s("subject") });
    return { ok: true, matched: false };
  }
  const d = await handleInbound(lead, text, s("subject") || s("Subject"), baseUrl(req), "email");
  return { ok: true, matched: true, intent: d.intent };
});
