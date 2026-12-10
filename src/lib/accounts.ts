import crypto from "node:crypto";
import { sendEmail } from "./channels";
import { env } from "./config";
import { all, get, insert, now, run, uid } from "./db";

/**
 * One-time links for team accounts: "set your password" for a new member (invite, 7 days) and
 * "reset your password" (1 hour). Only a hash of the token is stored, and each link works once.
 */
export type TokenPurpose = "invite" | "reset";
const HOURS: Record<TokenPurpose, number> = { invite: 24 * 7, reset: 1 };
const hash = (raw: string) => crypto.createHash("sha256").update(raw).digest("hex");

export async function issueToken(userId: string, purpose: TokenPurpose) {
  const raw = crypto.randomBytes(32).toString("base64url");
  // An older unused link of the same kind stops working when a new one is sent.
  await run("UPDATE password_tokens SET used_at = ? WHERE user_id = ? AND purpose = ? AND used_at IS NULL", now(), userId, purpose);
  await insert("password_tokens", {
    id: uid("pwt_"), user_id: userId, token_hash: hash(raw), purpose,
    expires_at: new Date(Date.now() + HOURS[purpose] * 3600e3).toISOString(), used_at: null, created_at: now(),
  });
  return raw;
}

type TokenRow = { id: string; user_id: string; purpose: TokenPurpose; expires_at: string; used_at: string | null };

/** The account a link belongs to, if the link is still valid (not used, not expired). */
export async function checkToken(raw: string) {
  if (!raw || raw.length > 100) return null;
  const t = await get<TokenRow>("SELECT id, user_id, purpose, expires_at, used_at FROM password_tokens WHERE token_hash = ?", hash(raw));
  if (!t || t.used_at || Date.parse(t.expires_at) < Date.now()) return null;
  const u = await get<{ id: string; email: string; name: string; session_version: number }>("SELECT id, email, name, session_version FROM users WHERE id = ?", t.user_id);
  return u ? { token: t, user: u } : null;
}

export const consumeToken = (id: string) => run("UPDATE password_tokens SET used_at = ? WHERE id = ?", now(), id);

export const passwordProblem = (pw: string) =>
  pw.length < 8 ? "Password must be at least 8 characters" : pw.length > 200 ? "Password is too long" : "";

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

/** Sends a sign-in link to a team member (never routed by test mode). */
export async function sendAccountEmail(to: string, kind: TokenPurpose, link: string, name: string) {
  const company = env.outreachCompany;
  const subject = kind === "invite" ? `You're invited to ${company}` : `Reset your ${company} password`;
  const lines = kind === "invite"
    ? [`Hi ${name},`, "", `You have been added to the ${company} outreach team. Set your password here (the link works once, for 7 days):`, link]
    : [`Hi ${name},`, "", "Someone asked to reset your password. Set a new one here (the link works once, for 1 hour):", link, "", "If this wasn't you, ignore this email. Your password stays the same."];
  const text = lines.join("\n");
  const html = lines.map((l) => (l === link ? `<p><a href="${esc(link)}">${kind === "invite" ? "Set your password" : "Reset your password"}</a></p>` : l ? `<p>${esc(l)}</p>` : "")).join("");
  return sendEmail({ to, subject, text, html, system: true });
}

/* ------------------------- Sign-up: email code (OTP) ------------------------- */

const CODE_MINUTES = 10, CODE_TRIES = 5;
const codeHash = (userId: string, code: string) => crypto.createHash("sha256").update(`${userId}:${code}`).digest("hex");

/** A fresh 6-digit code for this account (older codes stop working). Returns the code to email. */
export async function issueCode(userId: string) {
  const code = String(crypto.randomInt(0, 1_000_000)).padStart(6, "0");
  await run("UPDATE email_codes SET used_at = ? WHERE user_id = ? AND used_at IS NULL", now(), userId);
  await insert("email_codes", { id: uid("otp_"), user_id: userId, code_hash: codeHash(userId, code), expires_at: new Date(Date.now() + CODE_MINUTES * 60e3).toISOString(), attempts: 0, used_at: null, created_at: now() });
  return code;
}

/** Seconds until another code may be sent (one a minute). */
export async function codeCooldown(userId: string) {
  const last = await get<{ created_at: string }>("SELECT created_at FROM email_codes WHERE user_id = ? ORDER BY created_at DESC LIMIT 1", userId);
  return last ? Math.max(0, Math.ceil((Date.parse(last.created_at) + 60e3 - Date.now()) / 1000)) : 0;
}

/** Checks a code: "ok", or why not. Each wrong try counts; after 5 the code is spent. */
export async function checkCode(userId: string, code: string): Promise<"ok" | "wrong" | "expired" | "too_many"> {
  const c = await get<{ id: string; code_hash: string; expires_at: string; attempts: number }>(
    "SELECT id, code_hash, expires_at, attempts FROM email_codes WHERE user_id = ? AND used_at IS NULL ORDER BY created_at DESC LIMIT 1", userId);
  if (!c || Date.parse(c.expires_at) < Date.now()) return "expired";
  if (Number(c.attempts) >= CODE_TRIES) return "too_many";
  const given = codeHash(userId, code.replace(/\D/g, ""));
  if (given.length === c.code_hash.length && crypto.timingSafeEqual(Buffer.from(given), Buffer.from(c.code_hash))) {
    await run("UPDATE email_codes SET used_at = ? WHERE id = ?", now(), c.id);
    return "ok";
  }
  await run("UPDATE email_codes SET attempts = attempts + 1 WHERE id = ?", c.id);
  return Number(c.attempts) + 1 >= CODE_TRIES ? "too_many" : "wrong";
}

const plainEmail = (to: string, subject: string, lines: string[]) =>
  sendEmail({ to, subject, text: lines.join("\n"), html: lines.map((l) => (l ? `<p>${esc(l)}</p>` : "")).join(""), system: true });

export const sendCodeEmail = (to: string, name: string, code: string) =>
  sendEmail({
    to, subject: `${code} is your ${env.outreachCompany} code`, system: true,
    text: [`Hi ${name},`, "", `Your verification code is ${code}`, "", `It works for ${CODE_MINUTES} minutes. If you didn't sign up, ignore this email.`].join("\n"),
    html: `<p>Hi ${esc(name)},</p><p>Your verification code is</p><p style="font-size:28px;font-weight:700;letter-spacing:6px">${code}</p><p>It works for ${CODE_MINUTES} minutes. If you didn't sign up, ignore this email.</p>`,
  });

/** Tells the owners that a verified sign-up is waiting for them. */
export async function notifyOwners(name: string, email: string, link: string) {
  const owners = await all<{ email: string }>("SELECT email FROM users WHERE role = 'owner' AND status = 'active'");
  for (const o of owners) await plainEmail(o.email, `${name} wants to join ${env.outreachCompany}`, [`${name} (${email}) signed up and verified their email.`, "", `Approve or decline in Settings > Team: ${link}`]);
}

export const sendApprovedEmail = (to: string, name: string, link: string) =>
  plainEmail(to, `You're in: ${env.outreachCompany}`, [`Hi ${name},`, "", `Your account has been approved. Sign in here: ${link}`]);
