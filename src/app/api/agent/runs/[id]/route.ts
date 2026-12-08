import { z } from "zod";
import { authed, param, parseBody, HttpError } from "@/lib/api";
import { cancelRun, resumeRun, type AgentEvent } from "@/lib/agent/runtime";
import { approvalReply } from "@/lib/assistant";
import { aiStatus } from "@/lib/ai";
import { baseUrl } from "@/lib/outreach";
import { sseResponse } from "@/lib/sse";

/** Cancel a running task, or resume a stopped/failed one (resume streams like the chat). */
export const POST = authed(async ({ req, params, user }) => {
  const { action } = await parseBody(req, z.object({ action: z.enum(["cancel", "resume"]) }));
  const id = param(params, "id");
  if (action === "cancel") {
    const r = await cancelRun(user, id);
    if (!r.ok) throw new HttpError(409, r.error || "Can't cancel this task");
    return { ok: true };
  }
  const status = await aiStatus();
  if (status.state !== "ready") throw new HttpError(409, status.message);
  const base = baseUrl(req);
  return sseResponse(async (send) => {
    const r = await resumeRun(user, id, base, (e: AgentEvent) => { if (e.type !== "done") send(e); });
    const out = r.pending.length ? approvalReply(r.reply, r.pending) : { reply: r.reply, speak: r.reply };
    send({ type: "done", engine: "ai", runId: r.runId, status: r.status, ...out });
  });
});
