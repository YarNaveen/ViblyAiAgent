import { open, body, str, HttpError, ok } from "@/lib/api";
import { createSessionToken, sessionCookie, verifyPassword } from "@/lib/auth";
import { env } from "@/lib/config";
import { audit, get } from "@/lib/db";
import { clearLimit, clientIp, hit } from "@/lib/rate-limit";

export const POST = open(async (req) => {
  const b = await body(req);
  const email = str(b.email, 200).toLowerCase();
  // Slow down password guessing: per email+IP and per IP, 15-minute windows.
  const ip = clientIp(req);
  if (!(await hit(`login:${email}:${ip}`, env.loginAttempts, 900)) || !(await hit(`login-ip:${ip}`, env.loginAttempts * 5, 900))) {
    throw new HttpError(429, "Too many sign-in attempts. Please wait 15 minutes and try again.");
  }
  const u = await get<{ id: string; password_hash: string; session_version: number }>("SELECT id, password_hash, session_version FROM users WHERE email = ?", email);
  if (!u || !verifyPassword(typeof b.password === "string" ? b.password : "", u.password_hash)) {
    await audit("system", "auth.login_failed", null, undefined, { email, ip });
    throw new HttpError(401, "Wrong email or password");
  }
  await clearLimit(`login:${email}:${ip}`);
  await audit("user", "auth.login", u.id, undefined, { ip });
  return ok({ ok: true }, { headers: { "Set-Cookie": sessionCookie(createSessionToken(u.id, Number(u.session_version) || 0)) } });
});
