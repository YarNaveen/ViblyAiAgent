import { open, body, str, HttpError } from "@/lib/api";
import { issueToken, sendAccountEmail } from "@/lib/accounts";
import { audit, get } from "@/lib/db";
import { baseUrl } from "@/lib/outreach";
import { clientIp, hit } from "@/lib/rate-limit";

/**
 * "Forgot password": emails a one-time reset link. The answer is the same whether or not the
 * email has an account, so nobody can use this to find out who is on the team.
 */
export const POST = open(async (req) => {
  const b = await body(req);
  const email = str(b.email, 200).toLowerCase();
  const ip = clientIp(req);
  if (!(await hit(`forgot:${ip}`, 10, 900)) || !(await hit(`forgot:${email}`, 3, 900))) {
    throw new HttpError(429, "Too many requests. Please wait 15 minutes and try again.");
  }
  const reply = { ok: true, message: "If that email has an account, a reset link is on its way. Check your inbox (and spam)." };
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return reply;
  const u = await get<{ id: string; name: string }>("SELECT id, name FROM users WHERE email = ? AND status = 'active'", email);
  if (!u) {
    await audit("system", "auth.reset_unknown", null, undefined, { ip });
    return reply;
  }
  const token = await issueToken(u.id, "reset");
  const r = await sendAccountEmail(email, "reset", `${baseUrl(req)}/reset/${token}`, u.name);
  await audit("system", "auth.reset_requested", u.id, undefined, { ip, sent: r.ok });
  if (!r.ok) throw new HttpError(503, "We couldn't send the email right now. Ask the workspace owner to reset your password.");
  return reply;
});
