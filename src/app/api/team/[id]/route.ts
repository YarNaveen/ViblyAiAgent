import { z } from "zod";
import { authed, param, parseBody, HttpError } from "@/lib/api";
import { audit, count, get, run } from "@/lib/db";

const Change = z.object({ role: z.enum(["owner", "admin", "operator", "viewer"]).optional(), signOutEverywhere: z.boolean().optional(), remove: z.boolean().optional() });

/** Change a member's role, sign them out everywhere, or remove them (owner only). */
export const POST = authed(async ({ req, params, user }) => {
  const id = param(params, "id");
  const target = await get<{ id: string; role: string }>("SELECT id, role FROM users WHERE id = ?", id);
  if (!target) throw new HttpError(404, "No such team member");
  const b = await parseBody(req, Change);
  const owners = await count("SELECT COUNT(*) n FROM users WHERE role = 'owner'");
  const losingOwner = target.role === "owner" && (b.remove || (b.role && b.role !== "owner"));
  if (losingOwner && owners <= 1) throw new HttpError(400, "The workspace needs at least one owner");
  if (b.remove) {
    await run("DELETE FROM users WHERE id = ?", id);
    await audit("user", "team.remove", user.id, id);
    return { ok: true };
  }
  if (b.role) await run("UPDATE users SET role = ?, session_version = session_version + 1 WHERE id = ?", b.role, id);
  else if (b.signOutEverywhere) await run("UPDATE users SET session_version = session_version + 1 WHERE id = ?", id);
  await audit("user", "team.change", user.id, id, b);
  return { ok: true };
}, "team");
