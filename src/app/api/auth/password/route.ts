import { authed, body, HttpError, ok } from "@/lib/api";
import { passwordProblem } from "@/lib/accounts";
import { createSessionToken, hashPassword, sessionCookie, verifyPassword } from "@/lib/auth";
import { audit, get, run } from "@/lib/db";
import { hit } from "@/lib/rate-limit";

/** Change your own password (needs the current one). Signs out your other devices. */
export const POST = authed(async ({ req, user }) => {
  if (!(await hit(`pwchange:${user.id}`, 10, 900))) throw new HttpError(429, "Too many attempts. Please wait 15 minutes.");
  const b = await body(req);
  const current = typeof b.current === "string" ? b.current : "";
  const password = typeof b.password === "string" ? b.password : "";
  const u = await get<{ password_hash: string; session_version: number }>("SELECT password_hash, session_version FROM users WHERE id = ?", user.id);
  if (!u || !verifyPassword(current, u.password_hash)) throw new HttpError(400, "Your current password is not right");
  const problem = passwordProblem(password);
  if (problem) throw new HttpError(400, problem);
  if (current === password) throw new HttpError(400, "Choose a password different from the current one");
  const sv = (Number(u.session_version) || 0) + 1;
  await run("UPDATE users SET password_hash = ?, session_version = ? WHERE id = ?", hashPassword(password), sv, user.id);
  await audit("user", "auth.password_changed", user.id);
  return ok({ ok: true }, { headers: { "Set-Cookie": sessionCookie(createSessionToken(user.id, sv)) } });
});
