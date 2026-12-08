import { z } from "zod";
import { authed, parseBody, HttpError } from "@/lib/api";
import { hashPassword } from "@/lib/auth";
import { all, audit, get, insert, now, uid } from "@/lib/db";
import { ROLES } from "@/lib/rbac";

/** Team members (owner only). The owner sets a first password and shares it privately. */
export const GET = authed(async () => ({ users: await all("SELECT id, email, name, role, created_at FROM users ORDER BY created_at"), roles: ROLES }), "team");

const NewUser = z.object({
  email: z.string().trim().toLowerCase().email().max(200),
  name: z.string().trim().max(100).optional(),
  role: z.enum(["admin", "operator", "viewer"]),
  password: z.string().min(8).max(200),
});

export const POST = authed(async ({ req, user }) => {
  const b = await parseBody(req, NewUser);
  if (await get("SELECT id FROM users WHERE email = ?", b.email)) throw new HttpError(409, "That email is already on the team");
  const id = uid("usr_");
  await insert("users", { id, email: b.email, name: b.name || b.email.split("@")[0], password_hash: hashPassword(b.password), role: b.role, created_at: now() });
  await audit("user", "team.add", user.id, id, { email: b.email, role: b.role });
  return { user: { id, email: b.email, role: b.role } };
}, "team");
