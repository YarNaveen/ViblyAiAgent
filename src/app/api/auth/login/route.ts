import { open, body, str, HttpError, ok } from "@/lib/api";
import { createSessionToken, sessionCookie, verifyPassword } from "@/lib/auth";
import { get } from "@/lib/db";

export const POST = open(async (req) => {
  const b = await body(req);
  const u = get<{ id: string; password_hash: string }>("SELECT id, password_hash FROM users WHERE email = ?", str(b.email, 200).toLowerCase());
  if (!u || !verifyPassword(typeof b.password === "string" ? b.password : "", u.password_hash)) throw new HttpError(401, "Wrong email or password");
  return ok({ ok: true }, { headers: { "Set-Cookie": sessionCookie(createSessionToken(u.id)) } });
});
