import { open, body, str, HttpError, ok } from "@/lib/api";
import { createSessionToken, hashPassword, hasUsers, sessionCookie } from "@/lib/auth";
import { audit, insert, now, uid } from "@/lib/db";
import { clientIp, hit } from "@/lib/rate-limit";

/** First run only: creates the first team account (the owner). Afterwards the owner adds people. */
export const POST = open(async (req) => {
  if (!(await hit(`setup:${clientIp(req)}`, 10, 900))) throw new HttpError(429, "Too many attempts. Please wait a few minutes.");
  if (await hasUsers()) throw new HttpError(403, "Setup is already done. Please sign in.");
  const b = await body(req);
  const email = str(b.email, 200).toLowerCase();
  const password = typeof b.password === "string" ? b.password : "";
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new HttpError(400, "Enter a valid email");
  if (password.length < 8) throw new HttpError(400, "Password must be at least 8 characters");
  const id = uid("usr_");
  await insert("users", { id, email, name: str(b.name, 100) || email.split("@")[0], password_hash: hashPassword(password), role: "owner", created_at: now() });
  await audit("admin", "setup", id);
  return ok({ ok: true }, { headers: { "Set-Cookie": sessionCookie(createSessionToken(id)) } });
});
