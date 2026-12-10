import { z } from "zod";
import { authed, param, parseBody, HttpError } from "@/lib/api";
import { issueToken, sendAccountEmail, sendApprovedEmail } from "@/lib/accounts";
import { audit, get, run } from "@/lib/db";
import { baseUrl } from "@/lib/outreach";

type Member = { id: string; email: string; name: string; role: string; session_version: number; status: string };
async function member(id: string) {
  const m = await get<Member>("SELECT id, email, name, role, session_version, status FROM users WHERE id = ?", id);
  if (!m) throw new HttpError(404, "Not found");
  return m;
}

const Patch = z.object({ role: z.enum(["admin", "operator", "viewer"]).optional(), resend: z.boolean().optional(), approve: z.boolean().optional(), signOutEverywhere: z.boolean().optional() });

/** Change someone's role, sign them out everywhere, or send them a new set-password link (owner only). */
export const PATCH = authed(async ({ req, params, user }) => {
  const m = await member(param(params, "id"));
  const b = await parseBody(req, Patch);
  if (m.role === "owner") throw new HttpError(400, "The owner's account can't be changed here");
  if (b.approve) {
    if (m.status !== "pending") throw new HttpError(400, "This account isn't waiting for approval");
    await run("UPDATE users SET status = 'active', role = ? WHERE id = ?", b.role || "viewer", m.id);
    await audit("user", "team.approve", user.id, m.id, { role: b.role || "viewer" });
    await sendApprovedEmail(m.email, m.name, `${baseUrl(req)}/login`).catch(() => undefined);
    return { ok: true };
  }
  if (b.role) {
    // A new role takes effect at once: their current sessions are signed out.
    await run("UPDATE users SET role = ?, session_version = ? WHERE id = ?", b.role, (Number(m.session_version) || 0) + 1, m.id);
    await audit("user", "team.role", user.id, m.id, { role: b.role });
  } else if (b.signOutEverywhere) {
    await run("UPDATE users SET session_version = ? WHERE id = ?", (Number(m.session_version) || 0) + 1, m.id);
    await audit("user", "team.signout", user.id, m.id);
  }
  if (b.resend) {
    const link = `${baseUrl(req)}/reset/${await issueToken(m.id, "reset")}`;
    const sent = await sendAccountEmail(m.email, "reset", link, m.name);
    await audit("user", "team.resend", user.id, m.id, { emailed: sent.ok });
    return { ok: true, emailed: sent.ok, link };
  }
  return { ok: true };
}, "team");

/** Remove someone from the team: they can no longer sign in. Their past work stays. */
export const DELETE = authed(async ({ params, user }) => {
  const m = await member(param(params, "id"));
  if (m.id === user.id) throw new HttpError(400, "You can't remove yourself");
  if (m.role === "owner") throw new HttpError(400, "The owner can't be removed");
  await run("DELETE FROM password_tokens WHERE user_id = ?", m.id);
  await run("DELETE FROM email_codes WHERE user_id = ?", m.id);
  await run("DELETE FROM users WHERE id = ?", m.id);
  await audit("user", "team.remove", user.id, m.id, { email: m.email });
  return { ok: true };
}, "team");
