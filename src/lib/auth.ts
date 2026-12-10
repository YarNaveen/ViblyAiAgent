import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { DATA_DIR } from "./config";
import { get } from "./db";
import type { Role } from "./rbac";

/** Team login for the outreach dashboard. Vendors never log in: they use their personal link. */
export const SESSION_COOKIE = "vo_session";
const SESSION_DAYS = 30;
/** `workspace`: whose vendors this person sees ("main" = the original team; sign-ups get their own). */
export type User = { id: string; email: string; name: string; role: Role; created_at: string; workspace?: string };

let cached: string | null = null;
function secret() {
  if (cached) return cached;
  if (process.env.SESSION_SECRET) return (cached = process.env.SESSION_SECRET);
  const file = path.join(DATA_DIR, ".session-secret");
  fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(file)) fs.writeFileSync(file, crypto.randomBytes(32).toString("hex"));
  return (cached = fs.readFileSync(file, "utf8").trim());
}
const sign = (data: string) => crypto.createHmac("sha256", secret()).update(data).digest("base64url");
const same = (a: string, b: string) => a.length === b.length && crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b));

export function hashPassword(pw: string) {
  const salt = crypto.randomBytes(16).toString("hex");
  return `${salt}:${crypto.scryptSync(pw, salt, 64).toString("hex")}`;
}
export function verifyPassword(pw: string, stored: string) {
  const [salt, hash] = stored.split(":");
  if (!salt || !hash) return false;
  const test = crypto.scryptSync(pw, salt, 64);
  const known = Buffer.from(hash, "hex");
  return known.length === test.length && crypto.timingSafeEqual(known, test);
}

/** `sv` is the user's session version: bumping it signs that user out everywhere. */
export function createSessionToken(userId: string, sessionVersion = 0, days = SESSION_DAYS) {
  const payload = Buffer.from(JSON.stringify({ uid: userId, sv: sessionVersion, exp: Date.now() + days * 864e5 })).toString("base64url");
  return `${payload}.${sign(payload)}`;
}
export function readSessionToken(token: string | null): { uid: string; sv: number } | null {
  if (!token) return null;
  const [payload, sig] = token.split(".");
  if (!payload || !sig || !same(sign(payload), sig)) return null;
  try {
    const { uid, sv, exp } = JSON.parse(Buffer.from(payload, "base64url").toString());
    return typeof uid === "string" && exp > Date.now() ? { uid, sv: Number(sv) || 0 } : null;
  } catch {
    return null;
  }
}
/** `remember` = stay signed in for 30 days; otherwise the cookie ends when the browser closes. */
export const sessionCookie = (token: string, remember = true) =>
  `${SESSION_COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax${remember ? `; Max-Age=${SESSION_DAYS * 86400}` : ""}${process.env.NODE_ENV === "production" ? "; Secure" : ""}`;
export const clearCookie = `${SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`;

function readCookie(req: Request, name: string) {
  for (const part of (req.headers.get("cookie") || "").split(";")) {
    const [k, ...v] = part.trim().split("=");
    if (k === name) return decodeURIComponent(v.join("="));
  }
  return null;
}
export async function userFromRequest(req: Request): Promise<User | null> {
  const s = readSessionToken(readCookie(req, SESSION_COOKIE));
  if (!s) return null;
  const u = await get<User & { session_version: number; status: string | null }>("SELECT id, email, name, role, session_version, status, workspace, created_at FROM users WHERE id = ?", s.uid);
  if (!u || Number(u.session_version || 0) !== s.sv) return null;
  if (u.status && u.status !== "active") return null;
  return { id: u.id, email: u.email, name: u.name, role: u.role, created_at: u.created_at, workspace: u.workspace || "main" };
}
export const hasUsers = async () => Boolean(await get("SELECT id FROM users WHERE status = 'active' LIMIT 1"));
