import { authed, body, str, HttpError } from "@/lib/api";
import { approvalReply, command } from "@/lib/assistant";
import { decideAndResume, startAgent } from "@/lib/agent/runtime";
import { aiEnabled } from "@/lib/flags";
import { baseUrl } from "@/lib/outreach";
import type { ChatTurn } from "@/lib/llm";

/**
 * Assistant chat. "approve ap_…" / "reject ap_…" decide a pending request. Otherwise: Claude mode
 * (key + AI budget > $0) runs the tool-using agent; free mode runs the rule-based assistant.
 */
export const POST = authed(async ({ req, user }) => {
  const b = await body(req);
  const text = str(b.text, 500);
  if (!text) throw new HttpError(400, "Say something");
  const history: ChatTurn[] = (Array.isArray(b.history) ? b.history : [])
    .filter((m): m is ChatTurn => Boolean(m && typeof m === "object" && ["user", "assistant"].includes((m as ChatTurn).role) && typeof (m as ChatTurn).content === "string"))
    .slice(-6).map((m) => ({ role: m.role, content: m.content.slice(0, 600) }));
  const base = baseUrl(req);

  const decision = text.match(/^\s*(approve|reject)\s+(ap_[a-z0-9]+)\s*$/i);
  if (decision) {
    const r = await decideAndResume(user, decision[2], decision[1].toLowerCase() === "approve" ? "approved" : "rejected", base);
    return r.pending.length ? approvalReply(r.reply, r.pending) : { reply: r.reply, speak: r.reply, actions: [{ label: "Open Vendors", href: "/leads" }] };
  }
  if (await aiEnabled()) {
    try {
      const r = await startAgent(user, text, history, base);
      return r.pending.length ? approvalReply(r.reply, r.pending) : { reply: r.reply, speak: r.reply };
    } catch (e) {
      console.error("[agent]", e);
      // Fall back to the free assistant rather than leaving the user with nothing.
    }
  }
  return command(user, text, history);
});
