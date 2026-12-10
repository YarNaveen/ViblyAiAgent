import crypto from "node:crypto";
import { sendEmail } from "./channels";
import { env } from "./config";
import { get, insert, now, run, uid } from "./db";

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
