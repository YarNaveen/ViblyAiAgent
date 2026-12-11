import { authed, param, HttpError } from "@/lib/api";
import { get, now, run } from "@/lib/db";
import { wsOf } from "@/lib/workspace";

/** Marks this business's incoming replies as read (when someone opens the conversation). */
export const POST = authed(async ({ params, user }) => {
  const l = await get<{ id: string }>("SELECT id FROM leads WHERE id = ? AND workspace = ?", param(params, "id"), wsOf(user));
  if (!l) throw new HttpError(404, "Not found");
  await run("UPDATE lead_messages SET read_at = ? WHERE lead_id = ? AND direction = 'in' AND read_at IS NULL", now(), l.id);
  return { ok: true };
});
