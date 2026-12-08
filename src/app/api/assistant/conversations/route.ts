import { authed } from "@/lib/api";
import { all } from "@/lib/db";

/** The signed-in person's own chats with the assistant, newest first (title = their first message). */
export const GET = authed(async ({ user }) => {
  const rows = await all<{ conversation_id: string; started: string; updated: string; turns: number }>(
    "SELECT conversation_id, MIN(created_at) AS started, MAX(created_at) AS updated, COUNT(*) AS turns FROM chat_turns WHERE user_id = ? GROUP BY conversation_id ORDER BY MAX(created_at) DESC LIMIT 50",
    user.id);
  const firsts = rows.length
    ? await all<{ conversation_id: string; content: string; created_at: string }>(
      `SELECT conversation_id, content, created_at FROM chat_turns WHERE user_id = ? AND role = 'user' AND conversation_id IN (${rows.map(() => "?").join(",")}) ORDER BY created_at ASC`,
      user.id, ...rows.map((r) => r.conversation_id))
    : [];
  const title = new Map<string, string>();
  for (const f of firsts) if (!title.has(f.conversation_id)) title.set(f.conversation_id, f.content.replace(/\s+/g, " ").slice(0, 80));
  return {
    conversations: rows.map((r) => ({ id: r.conversation_id, title: title.get(r.conversation_id) || "New chat", started: r.started, updated: r.updated, turns: Number(r.turns) })),
  };
});
