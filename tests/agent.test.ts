import { beforeAll, describe, expect, it } from "vitest";
import type { AiProvider, NativeMessage, ToolResult, TurnRequest, TurnResult } from "@/lib/ai";

// A fake provider: lets the tests drive the real runtime without any network call or cost.
// It can only be installed under Vitest (setTestProvider refuses otherwise).
type Step = { text?: string; calls?: { name: string; input: unknown }[]; stop?: TurnResult["stopReason"]; throws?: Error; waitForAbort?: boolean };
const script: Step[] = [];
const seen: TurnRequest[] = [];
let n = 0;
const fake: AiProvider = {
  id: "fake", label: "Fake (tests only)", model: "fake-1",
  configured: () => true, missing: () => "",
  costUsd: (u) => (u.inputTokens + u.outputTokens) / 1_000_000,
  userMessage: (text) => ({ role: "user", content: text }),
  assistantText: (text) => ({ role: "assistant", content: text }),
  toolResults: (results: ToolResult[]) => ({ role: "user", content: results.map((r) => ({ type: "tool_result", tool_use_id: r.id, content: r.content, is_error: r.isError })) }),
  async turn(req, events) {
    seen.push(JSON.parse(JSON.stringify({ ...req, signal: undefined })));
    const s = script.shift();
    if (!s) throw new Error("no scripted step");
    if (s.waitForAbort) await new Promise((_, rej) => req.signal?.addEventListener("abort", () => rej(new Error("aborted"))));
    if (s.throws) throw s.throws;
    if (s.text) for (const w of s.text.split(" ")) events?.onText?.(w + " ");
    const calls = (s.calls || []).map((c) => ({ id: `tu_${++n}`, ...c }));
    const message: NativeMessage = { role: "assistant", content: [...(s.text ? [{ type: "text", text: s.text }] : []), ...calls.map((c) => ({ type: "tool_use", id: c.id, name: c.name, input: c.input }))] };
    return { message, text: s.text || "", toolCalls: calls, stopReason: s.stop || (calls.length ? "tool_use" : "end"), usage: { inputTokens: 100, outputTokens: 20, cacheReadTokens: 0, cacheWriteTokens: 0 }, model: "fake-1" };
  },
  async structured() { throw new Error("not used"); },
};

let rt: typeof import("@/lib/agent/runtime");
let helpers: typeof import("./helpers");
let db: typeof import("@/lib/db");
let flags: typeof import("@/lib/flags");

beforeAll(async () => {
  (await import("@/lib/ai")).setTestProvider(fake);
  flags = await import("@/lib/flags");
  await flags.setAiBudgetUsd(5);
  rt = await import("@/lib/agent/runtime");
  helpers = await import("./helpers");
  db = await import("@/lib/db");
});

const conv = () => `cv_${Math.random().toString(36).slice(2, 12)}`;
const msgStatus = async (id: string) => (await db.get<{ status: string }>("SELECT status FROM lead_messages WHERE id = ?", id))?.status;

describe("agent runtime", () => {
  it("plans with several tools, streams text and records real usage", async () => {
    const user = await helpers.makeUser("owner");
    script.push({ calls: [{ name: "get_status", input: {} }, { name: "list_leads", input: { status: "any", research: "any", limit: 5 } }] }, { text: "You have no vendors yet." });
    const events: string[] = [];
    const r = await rt.startAgent(user, "how are we doing?", conv(), "http://x", (e) => events.push(e.type === "tool" ? `tool:${e.name}:${e.state}` : e.type));
    expect(r.reply).toBe("You have no vendors yet.");
    expect(r.status).toBe("done");
    expect(events).toContain("tool:get_status:done");
    expect(events).toContain("tool:list_leads:done");
    expect(events).toContain("text");
    expect(await db.count("SELECT COUNT(*) n FROM cost_ledger WHERE provider = 'fake' AND ref = ?", `agent:${r.runId}`)).toBe(2);
  });

  it("keeps conversation context between requests", async () => {
    const user = await helpers.makeUser("owner");
    const c = conv();
    script.push({ text: "Noted, Nizamabad." });
    await rt.startAgent(user, "We focus on Nizamabad.", c, "http://x");
    script.push({ text: "Nizamabad." });
    await rt.startAgent(user, "Which city do we focus on?", c, "http://x");
    const sent = seen[seen.length - 1].messages as { role: string; content: unknown }[];
    expect(sent.map((m) => m.role)).toEqual(["user", "assistant", "user"]);
    expect(sent[0].content).toBe("We focus on Nizamabad.");
  });

  it("only offers tools the person's role allows", async () => {
    const viewer = await helpers.makeUser("viewer");
    script.push({ text: "ok" });
    await rt.startAgent(viewer, "hi", conv(), "http://x");
    const names = seen[seen.length - 1].tools.map((t) => t.name);
    expect(names).not.toContain("request_send");
    expect(names).not.toContain("start_discovery");
  });

  it("rejects invalid tool input without running it", async () => {
    const user = await helpers.makeUser("owner");
    script.push({ calls: [{ name: "request_send", input: { message_ids: [] } }] }, { text: "Sorry." });
    const r = await rt.startAgent(user, "send", conv(), "http://x");
    expect(r.pending).toEqual([]);
    const last = seen[seen.length - 1].messages.at(-1) as { content: { is_error?: boolean; content: string }[] };
    expect(last.content[0].is_error).toBe(true);
    expect(last.content[0].content).toMatch(/INVALID_INPUT/);
  });

  it("pauses for approval before sending; a rejection sends nothing and is reported as a rejection", async () => {
    const user = await helpers.makeUser("owner");
    const m = await helpers.makeDraft(await helpers.makeLead());
    script.push({ calls: [{ name: "request_send", input: { message_ids: [m], reason: "first contact" } }] });
    const r = await rt.startAgent(user, "send the draft", conv(), "http://x");
    expect(r.status).toBe("waiting_approval");
    expect(r.pending).toHaveLength(1);
    expect(await msgStatus(m)).toBe("draft");

    script.push({ text: "Okay, not sent." });
    const res = await rt.decideAndResume(user, r.pending[0].approvalId, "rejected", "http://x");
    expect(res.reply).toBe("Okay, not sent.");
    expect(await msgStatus(m)).toBe("draft");
    const resumed = seen[seen.length - 1].messages.at(-1) as { content: { content: string; is_error?: boolean }[] };
    expect(resumed.content.at(-1)?.content).toMatch(/rejected/);
    expect(resumed.content.at(-1)?.is_error).toBe(true);
  });

  it("an approval can be decided only once; approved while sending is off means queued, not sent", async () => {
    const user = await helpers.makeUser("owner");
    const m = await helpers.makeDraft(await helpers.makeLead());
    script.push({ calls: [{ name: "request_send", input: { message_ids: [m], reason: "x" } }] });
    const r = await rt.startAgent(user, "send", conv(), "http://x");
    script.push({ text: "Approved, but sending is off." });
    await rt.decideAndResume(user, r.pending[0].approvalId, "approved", "http://x");
    expect(await msgStatus(m)).toBe("approved");
    const again = await rt.decideAndResume(user, r.pending[0].approvalId, "approved", "http://x");
    expect(again.reply).toMatch(/already handled/);
  });

  it("can be cancelled mid-call and resumed", async () => {
    const user = await helpers.makeUser("owner");
    script.push({ waitForAbort: true });
    const p = rt.startAgent(user, "long task", conv(), "http://x");
    let runId = "";
    for (let i = 0; i < 50 && !runId; i++) {
      await new Promise((res) => setTimeout(res, 20));
      runId = (await db.get<{ id: string }>("SELECT id FROM agent_runs WHERE user_id = ? AND status = 'running'", user.id))?.id || "";
    }
    expect((await rt.cancelRun(user, runId)).ok).toBe(true);
    const r = await p;
    expect(r.status).toBe("cancelled");

    script.push({ text: "Picked it up again." });
    const resumed = await rt.resumeRun(user, runId, "http://x");
    expect(resumed.status).toBe("done");
    expect(resumed.reply).toBe("Picked it up again.");
  });

  it("cancelling a task that waits for approval withdraws the request", async () => {
    const user = await helpers.makeUser("owner");
    const m = await helpers.makeDraft(await helpers.makeLead());
    script.push({ calls: [{ name: "request_send", input: { message_ids: [m], reason: "x" } }] });
    const r = await rt.startAgent(user, "send", conv(), "http://x");
    expect((await rt.cancelRun(user, r.runId)).ok).toBe(true);
    expect((await db.get<{ status: string }>("SELECT status FROM approvals WHERE id = ?", r.pending[0].approvalId))?.status).toBe("rejected");
    expect(await msgStatus(m)).toBe("draft");
  });

  it("reports an AI failure as a failure (no silent fallback) and can resume", async () => {
    const user = await helpers.makeUser("owner");
    script.push({ throws: new Error("overloaded") });
    const r = await rt.startAgent(user, "hi", conv(), "http://x");
    expect(r.status).toBe("failed");
    expect(r.reply).toMatch(/AI request failed: overloaded/);
    script.push({ text: "Back now." });
    expect((await rt.resumeRun(user, r.runId, "http://x")).reply).toBe("Back now.");
  });

  it("stops when the AI budget is used up", async () => {
    const user = await helpers.makeUser("owner");
    await flags.setAiBudgetUsd(0.000001);
    const r = await rt.startAgent(user, "hi", conv(), "http://x");
    expect(r.status).toBe("failed");
    expect(r.reply).toMatch(/budget/);
    await flags.setAiBudgetUsd(5);
  });

  it("a person can't cancel someone else's task", async () => {
    const a = await helpers.makeUser("owner");
    const b = await helpers.makeUser("owner");
    script.push({ calls: [{ name: "request_send", input: { message_ids: ["lm_none_x"], reason: "x" } }] });
    const r = await rt.startAgent(a, "send", conv(), "http://x");
    expect((await rt.cancelRun(b, r.runId)).ok).toBe(false);
  });
});
