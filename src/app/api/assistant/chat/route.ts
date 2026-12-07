import { authed, body, str, HttpError } from "@/lib/api";
import { command } from "@/lib/assistant";
import type { ChatTurn } from "@/lib/llm";

export const POST = authed(async ({ req, user }) => {
  const b = await body(req);
  const text = str(b.text, 500);
  if (!text) throw new HttpError(400, "Say something");
  const history: ChatTurn[] = (Array.isArray(b.history) ? b.history : [])
    .filter((m): m is ChatTurn => Boolean(m && typeof m === "object" && ["user", "assistant"].includes((m as ChatTurn).role) && typeof (m as ChatTurn).content === "string"))
    .slice(-6).map((m) => ({ role: m.role, content: m.content.slice(0, 600) }));
  return command(user, text, history);
});
