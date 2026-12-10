import { z } from "zod";
import { authed, parseBody, HttpError } from "@/lib/api";
import { issueToken, sendAccountEmail } from "@/lib/accounts";
import { hashPassword } from "@/lib/auth";
import { all, audit, get, insert, now, run, uid } from "@/lib/db";
import { baseUrl } from "@/lib/outreach";
import { ROLES } from "@/lib/rbac";
import crypto from "node:crypto";
import { wsOf } from "@/lib/workspace";

/** Team members (owner only). New people get an email link to set their own password. */
export const GET = authed(async ({ user }) => ({
  // People in this workspace; unverified ones (email code not entered yet) are not shown.
  users: await all("SELECT id, email, name, role, status, created_at FROM users WHERE status <> 'unverified' AND workspace = ? ORDER BY created_at", wsOf(user)),
  roles: ROLES,
}), "team");

const NewUser = z.object({
  email: z.string().trim().toLowerCase().email("Enter a valid email").max(200),
  name: z.string().trim().max(100).optional(),
  role: z.enum(["admin", "operator", "viewer"]),
});

export const POST = authed(async ({ req, user }) => {
  const b = await parseBody(req, NewUser);
  const had = await get<{ status: string }>("SELECT status FROM users WHERE email = ?", b.email);
  if (had?.status === "pending") throw new HttpError(409, "That person already has an account.");
  if (had?.status === "unverified") await run("DELETE FROM users WHERE email = ? AND status = 'unverified'", b.email);
  else if (had) throw new HttpError(409, "That email is already on the team");
  const id = uid("usr_");
  const name = b.name || b.email.split("@")[0];
  // A random password nobody knows: the person sets their own through the invite link.
  await insert("users", { id, email: b.email, name, password_hash: hashPassword(crypto.randomBytes(24).toString("hex")), role: b.role, status: "active", workspace: wsOf(user), created_at: now() });
  const link = `${baseUrl(req)}/reset/${await issueToken(id, "invite")}`;
  const sent = await sendAccountEmail(b.email, "invite", link, name);
  await audit("user", "team.add", user.id, id, { email: b.email, role: b.role, emailed: sent.ok });
  return { user: { id, email: b.email, name, role: b.role }, emailed: sent.ok, link };
}, "team");
