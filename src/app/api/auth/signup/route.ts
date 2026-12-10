import { open, body, str, HttpError } from "@/lib/api";
import { codeCooldown, issueCode, passwordProblem, sendCodeEmail } from "@/lib/accounts";
import { hashPassword, hasUsers } from "@/lib/auth";
import { audit, get, insert, now, run, uid } from "@/lib/db";
import { clientIp, hit } from "@/lib/rate-limit";

/**
 * Sign-up, step 1: name, email, password. Emails a 6-digit code. The account can't sign in until
 * the code is entered (proves the email is theirs) AND an owner approves it (keeps strangers out).
 */
export const POST = open(async (req) => {
  if (!(await hasUsers())) throw new HttpError(400, "Create the first (owner) account instead.");
  const ip = clientIp(req);
  if (!(await hit(`signup:${ip}`, 8, 3600))) throw new HttpError(429, "Too many sign-ups from here. Please try again in an hour.");
  const b = await body(req);
  const email = str(b.email, 200).toLowerCase();
  const name = str(b.name, 100).trim();
  const password = typeof b.password === "string" ? b.password : "";
  if (!name) throw new HttpError(400, "Please enter your name");
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new HttpError(400, "Enter a valid email");
  const problem = passwordProblem(password);
  if (problem) throw new HttpError(400, problem);

  const existing = await get<{ id: string; status: string }>("SELECT id, status FROM users WHERE email = ?", email);
  if (existing && existing.status !== "unverified") {
    throw new HttpError(409, existing.status === "pending" ? "This email is already signed up and waiting for the owner's approval." : "That email already has an account. Sign in, or use Forgot password.", existing.status === "pending" ? "pending" : "exists");
  }
  let id = existing?.id;
  if (id) {
    // Signing up again before verifying: keep the latest name and password.
    await run("UPDATE users SET name = ?, password_hash = ? WHERE id = ?", name, hashPassword(password), id);
    const wait = await codeCooldown(id);
    if (wait > 0) return { ok: true, email, wait };
  } else {
    id = uid("usr_");
    await insert("users", { id, email, name, password_hash: hashPassword(password), role: "viewer", status: "unverified", created_at: now() });
  }
  const sent = await sendCodeEmail(email, name, await issueCode(id));
  await audit("system", "auth.signup", id, undefined, { ip, emailed: sent.ok });
  if (!sent.ok) throw new HttpError(503, "We couldn't send the code email right now. Please try again in a few minutes.");
  return { ok: true, email, wait: 60 };
});
