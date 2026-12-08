import { authed, param, HttpError } from "@/lib/api";
import { all, run } from "@/lib/db";

const valid = (id: string) => /^[a-zA-Z0-9_-]{8,64}$/.test(id);

/** One of the person's chats, oldest message first. Only their own chats are readable. */
export const GET = authed(async ({ params, user }) => {
  const id = param(params, "id");
  if (!valid(id)) throw new HttpError(400, "Invalid chat");
  const turns = await all<{ role: "user" | "assistant"; content: string; engine: string; run_id: string | null; created_at: string }>(
    "SELECT role, content, engine, run_id, created_at FROM chat_turns WHERE conversation_id = ? AND user_id = ? ORDER BY created_at ASC LIMIT 400", id, user.id);
  return { id, turns };
});

/** Deletes one of the person's own chats (its messages). Tasks, approvals and leads are not touched. */
export const DELETE = authed(async ({ params, user }) => {
  const id = param(params, "id");
  if (!valid(id)) throw new HttpError(400, "Invalid chat");
  await run("DELETE FROM chat_turns WHERE conversation_id = ? AND user_id = ?", id, user.id);
  return { ok: true };
});
