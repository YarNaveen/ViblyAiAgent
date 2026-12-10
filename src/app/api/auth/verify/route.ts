import { open, body, str, HttpError } from "@/lib/api";
import { checkCode, codeCooldown, issueCode, notifyOwners, sendCodeEmail } from "@/lib/accounts";
import { audit, get, now, run } from "@/lib/db";
import { baseUrl } from "@/lib/outreach";
import { clientIp, hit } from "@/lib/rate-limit";

type U = { id: string; name: string; status: string };

/**
 * Sign-up, step 2: the 6-digit code from the email. `resend: true` sends a new code instead
 * (one a minute). A right code moves the account to "waiting for the owner's approval".
 */
export const POST = open(async (req) => {
  const ip = clientIp(req);
  if (!(await hit(`verify:${ip}`, 30, 900))) throw new HttpError(429, "Too many tries. Please wait 15 minutes.");
  const b = await body(req);
  const email = str(b.email, 200).toLowerCase();
  const u = await get<U>("SELECT id, name, status FROM users WHERE email = ?", email);
  if (!u || u.status !== "unverified") {
    if (u?.status === "pending") return { ok: true, status: "pending" };
    if (u?.status === "active") return { ok: true, status: "active" };
    throw new HttpError(400, "We couldn't find that sign-up. Please sign up again.");
  }
  if (b.resend) {
    const wait = await codeCooldown(u.id);
    if (wait > 0) throw new HttpError(429, `Please wait ${wait} seconds before asking for a new code.`, "cooldown");
    const sent = await sendCodeEmail(email, u.name, await issueCode(u.id));
    if (!sent.ok) throw new HttpError(503, "We couldn't send the email right now. Please try again shortly.");
    return { ok: true, resent: true, wait: 60 };
  }
  const r = await checkCode(u.id, str(b.code, 20));
  if (r === "wrong") throw new HttpError(400, "That code isn't right. Check the email and try again.", "wrong");
  if (r === "expired") throw new HttpError(400, "That code has expired. Press Resend code for a new one.", "expired");
  if (r === "too_many") throw new HttpError(400, "Too many wrong tries. Press Resend code for a new one.", "too_many");
  await run("UPDATE users SET status = 'pending', email_verified_at = ? WHERE id = ?", now(), u.id);
  await audit("user", "auth.email_verified", u.id, undefined, { ip });
  await notifyOwners(u.name, email, `${baseUrl(req)}/settings`).catch(() => undefined);
  return { ok: true, status: "pending" };
});
