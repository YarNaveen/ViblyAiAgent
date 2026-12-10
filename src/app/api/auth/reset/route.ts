import { open, body, str, HttpError, ok } from "@/lib/api";
import { checkToken, consumeToken, passwordProblem } from "@/lib/accounts";
import { createSessionToken, hashPassword, sessionCookie } from "@/lib/auth";
import { audit, run } from "@/lib/db";
import { clientIp, hit } from "@/lib/rate-limit";

/** Who a set-password / reset link is for (so the page can greet them), if it is still valid. */
export const GET = open(async (req) => {
  const t = await checkToken(new URL(req.url).searchParams.get("token") || "");
  if (!t) throw new HttpError(400, "This link has expired or was already used. Ask for a new one.");
  return { email: t.user.email, name: t.user.name, purpose: t.token.purpose };
});

/** Sets the new password, signs the person out everywhere else, and signs them in here. */
export const POST = open(async (req) => {
  if (!(await hit(`reset:${clientIp(req)}`, 20, 900))) throw new HttpError(429, "Too many attempts. Please wait a few minutes.");
  const b = await body(req);
  const password = typeof b.password === "string" ? b.password : "";
  const problem = passwordProblem(password);
  if (problem) throw new HttpError(400, problem);
  const t = await checkToken(str(b.token, 100));
  if (!t) throw new HttpError(400, "This link has expired or was already used. Ask for a new one.");
  const sv = (Number(t.user.session_version) || 0) + 1;
  await run("UPDATE users SET password_hash = ?, session_version = ? WHERE id = ?", hashPassword(password), sv, t.user.id);
  await consumeToken(t.token.id);
  await audit("user", t.token.purpose === "invite" ? "auth.invite_accepted" : "auth.password_reset", t.user.id);
  return ok({ ok: true }, { headers: { "Set-Cookie": sessionCookie(createSessionToken(t.user.id, sv)) } });
});
