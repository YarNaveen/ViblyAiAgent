import { authed, body, str, HttpError } from "@/lib/api";
import { aiStatus } from "@/lib/ai";
import { approvalReply, command } from "@/lib/assistant";
import { all } from "@/lib/db";
import { decideAndResume, resumeRun, saveTurn, startAgent, type AgentEvent } from "@/lib/agent/runtime";
import { baseUrl } from "@/lib/outreach";
import { can } from "@/lib/rbac";
import { sseResponse } from "@/lib/sse";
import type { ChatTurn } from "@/lib/llm";

/**
 * Assistant chat, streamed as server-sent events.
 *  - "approve ap_…" / "reject ap_…" decide a pending request (and resume its task).
 *  - When an AI provider is configured and the budget allows, the real agent runs.
 *  - Otherwise the rule-based helper answers, and every reply says plainly that AI is not on.
 *    A failed AI call is reported as a failure, never silently replaced by the helper.
 * Final event: { type: "done", engine: "ai" | "rules", reply, speak, cards?, actions?, notice? }.
 */
export const POST = authed(async ({ req, user }) => {
  const b = await body(req);
  const text = str(b.text, 2000);
  if (!text) throw new HttpError(400, "Say something");
  const conversationId = /^[a-zA-Z0-9_-]{8,64}$/.test(String(b.conversationId || "")) ? String(b.conversationId) : `cv_${crypto.randomUUID()}`;
  const base = baseUrl(req);
  const status = await aiStatus();

  return sseResponse(async (send) => {
    send({ type: "conversation", conversationId, ai: { state: status.state, message: status.message } });
    const emit = (e: AgentEvent) => {
      if (e.type === "done") return; // the final event below carries the reply
      send(e);
    };

    const decision = text.match(/^\s*(approve|reject)\s+(ap_[a-z0-9]+)\s*$/i);
    if (decision) {
      if (!can(user.role, "approve_send")) {
        send({ type: "done", engine: "rules", reply: "Your role can't approve or reject requests. Ask the owner or an admin.", speak: "Your role can't approve or reject requests." });
        return;
      }
      const r = await decideAndResume(user, decision[2], decision[1].toLowerCase() === "approve" ? "approved" : "rejected", base, emit);
      const out = r.pending.length ? approvalReply(r.reply, r.pending) : { reply: r.reply, speak: r.reply, actions: [{ label: "Open Vendors", href: "/leads" }] };
      send({ type: "done", engine: status.state === "ready" ? "ai" : "rules", ...out });
      return;
    }

    if (status.state === "ready") {
      // "continue" picks up this conversation's last task if it was stopped or failed.
      if (/^\s*(continue|resume|go on|carry on|keep going)\b/i.test(text)) {
        const last = await all<{ id: string }>(
          "SELECT r.id FROM chat_turns t JOIN agent_runs r ON r.id = t.run_id WHERE t.conversation_id = ? AND t.user_id = ? AND r.status IN ('cancelled','failed') AND t.created_at = (SELECT MAX(created_at) FROM chat_turns WHERE conversation_id = ? AND user_id = ? AND role = 'assistant')",
          conversationId, user.id, conversationId, user.id);
        if (last[0]) {
          await saveTurn(conversationId, user.id, "user", text, "ai");
          const r = await resumeRun(user, last[0].id, base, emit);
          await saveTurn(conversationId, user.id, "assistant", r.reply, "ai", r.runId);
          const out = r.pending.length ? approvalReply(r.reply, r.pending) : { reply: r.reply, speak: r.reply };
          send({ type: "done", engine: "ai", runId: r.runId, status: r.status, ...out });
          return;
        }
      }
      const r = await startAgent(user, text, conversationId, base, emit);
      const out = r.pending.length ? approvalReply(r.reply, r.pending) : { reply: r.reply, speak: r.reply };
      send({ type: "done", engine: "ai", runId: r.runId, status: r.status, ...out });
      return;
    }

    // No AI: the rule-based helper, clearly labelled.
    const history = (await all<ChatTurn>("SELECT role, content FROM chat_turns WHERE conversation_id = ? AND user_id = ? ORDER BY created_at DESC LIMIT 6", conversationId, user.id)).reverse();
    await saveTurn(conversationId, user.id, "user", text, "rules");
    const out = await command(user, text, history);
    await saveTurn(conversationId, user.id, "assistant", out.reply, "rules");
    send({ type: "done", engine: "rules", notice: status.message, ...out });
  });
});
