import { open, body, str, HttpError, ok } from "@/lib/api";
import { createSessionToken, sessionCookie, verifyPassword } from "@/lib/auth";
import { env } from "@/lib/config";
import { audit, get, run } from "@/lib/db";
import { clearLimit, clientIp, hit } from "@/lib/rate-limit";
import { codeCooldown, issueCode, sendCodeEmail } from "@/lib/accounts";

export const POST = open(async (req) => {
  const b = await body(req);
  const email = str(b.email, 200).toLowerCase();
  // Slow down password guessing: per email+IP and per IP, 15-minute windows.
  const ip = clientIp(req);
  if (!(await hit(`login:${email}:${ip}`, env.loginAttempts, 900)) || !(await hit(`login-ip:${ip}`, env.loginAttempts * 5, 900))) {
    throw new HttpError(429, "Too many sign-in attempts. Please wait 15 minutes and try again.");
  }
  const u = await get<{ id: string; name: string; password_hash: string; session_version: number; status: string | null }>("SELECT id, name, password_hash, session_version, status FROM users WHERE email = ?", email);
  if (!u || !verifyPassword(typeof b.password === "string" ? b.password : "", u.password_hash)) {
    await audit("system", "auth.login_failed", null, undefined, { email, ip });
    throw new HttpError(401, "Wrong email or password");
  }
  await clearLimit(`login:${email}:${ip}`);
  if (u.status === "unverified") {
    // Right password, email not confirmed yet: send a fresh code (at most one a minute).
    if ((await codeCooldown(u.id)) === 0) await sendCodeEmail(email, u.name, await issueCode(u.id));
    throw new HttpError(403, "Please confirm your email first. We've sent you a 6-digit code.", "unverified");
  }
  // Older sign-ups that were waiting for approval: their email is confirmed, so they're in.
  if (u.status === "pending") await run("UPDATE users SET status = 'active' WHERE id = ?", u.id);
  const remember = b.remember !== false;
  await audit("user", "auth.login", u.id, undefined, { ip, remember });
  return ok({ ok: true, name: u.name }, { headers: { "Set-Cookie": sessionCookie(createSessionToken(u.id, Number(u.session_version) || 0, remember ? 30 : 1), remember) } });
});
