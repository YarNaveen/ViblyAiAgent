import { beforeAll, describe, expect, it } from "vitest";
import { AiBusyError, type ChatItem } from "@/lib/ai";
import { makeFake } from "./fake-ai";

// Primary (paid, budget-limited) and a free fallback, both scripted fakes.
const { provider: fake, script, seen } = makeFake("fake");
const backup = makeFake("backup", { free: true });

let rt: typeof import("@/lib/agent/runtime");
let helpers: typeof import("./helpers");
let db: typeof import("@/lib/db");
let flags: typeof import("@/lib/flags");

beforeAll(async () => {
  (await import("@/lib/ai")).setTestProvider([fake, backup.provider]);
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
    const sent = seen[seen.length - 1].messages;
    expect(sent.map((m) => m.role)).toEqual(["user", "assistant", "user"]);
    expect(sent[0]).toEqual({ role: "user", text: "We focus on Nizamabad." });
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
    const last = seen[seen.length - 1].messages.at(-1) as Extract<ChatItem, { role: "tool" }>;
    expect(last.role).toBe("tool");
    expect(last.results[0]).toMatchObject({ name: "request_send", isError: true });
    expect(last.results[0].content).toMatch(/INVALID_INPUT/);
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
    const resumed = seen[seen.length - 1].messages.at(-1) as Extract<ChatItem, { role: "tool" }>;
    expect(resumed.results.at(-1)?.content).toMatch(/rejected/);
    expect(resumed.results.at(-1)?.isError).toBe(true);
    expect(resumed.results.at(-1)?.name).toBe("request_send");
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

  it("stops when the AI budget is used up and no free provider is configured", async () => {
    const ai = await import("@/lib/ai");
    const user = await helpers.makeUser("owner");
    ai.setTestProvider([fake]);
    await flags.setAiBudgetUsd(0.000001);
    try {
      const r = await rt.startAgent(user, "hi", conv(), "http://x");
      expect(r.status).toBe("failed");
      expect(r.reply).toMatch(/budget/);
    } finally {
      await flags.setAiBudgetUsd(5);
      ai.setTestProvider([fake, backup.provider]);
    }
  });

  it("a paid primary without budget is paused and the free provider answers (nothing is charged)", async () => {
    const ai = await import("@/lib/ai");
    const user = await helpers.makeUser("owner");
    await flags.setAiBudgetUsd(0);
    try {
      const st = await ai.aiStatus();
      expect(st.state).toBe("ready");
      expect(st.provider).toBe("backup");
      expect(st.paused?.id).toBe("fake");
      expect(st.message).toMatch(/paused/);
      const before = seen.length;
      backup.script.push({ text: "Free answer." });
      const r = await rt.startAgent(user, "hi", conv(), "http://x");
      expect(r.status).toBe("done");
      expect(r.reply).toBe("Free answer.");
      expect(seen.length).toBe(before); // the paid fake was never called
    } finally {
      await flags.setAiBudgetUsd(5);
    }
  });

  it("a person can't cancel someone else's task", async () => {
    const a = await helpers.makeUser("owner");
    const b = await helpers.makeUser("owner");
    script.push({ calls: [{ name: "request_send", input: { message_ids: ["lm_none_x"], reason: "x" } }] });
    const r = await rt.startAgent(a, "send", conv(), "http://x");
    expect((await rt.cancelRun(b, r.runId)).ok).toBe(false);
  });

  it("moves to the fallback provider when the primary is rate-limited, mid-task", async () => {
    const user = await helpers.makeUser("owner");
    script.push({ calls: [{ name: "get_status", input: {} }] }, { throws: new AiBusyError("Fake", "Fake is rate-limited (HTTP 429)") });
    backup.script.push({ text: "Done on the backup." });
    const events: string[] = [];
    const r = await rt.startAgent(user, "status please", conv(), "http://x", (e) => events.push(e.type === "notice" ? `notice:${e.message}` : e.type));
    expect(r.status).toBe("done");
    expect(r.reply).toBe("Done on the backup.");
    expect(events.some((e) => /notice:.*rate-limited.*Switching to Fake backup/.test(e))).toBe(true);
    // The backup got the whole neutral history, including the primary's tool call and its result.
    const got = backup.seen.at(-1)!.messages;
    expect(got.map((m) => m.role)).toEqual(["user", "assistant", "tool"]);
    expect(await db.count("SELECT COUNT(*) n FROM cost_ledger WHERE provider = 'backup' AND ref = ? AND usd = 0", `agent:${r.runId}`)).toBe(1);
    expect((await db.get<{ provider: string }>("SELECT provider FROM agent_runs WHERE id = ?", r.runId))?.provider).toBe("backup");
  });

  it("does not fall back after text was already streamed (nothing is shown twice)", async () => {
    const user = await helpers.makeUser("owner");
    script.push({ text: "Half an", textThenThrow: new AiBusyError("Fake", "Fake is busy (HTTP 503)") });
    const before = backup.seen.length;
    const r = await rt.startAgent(user, "hi", conv(), "http://x");
    expect(r.status).toBe("failed");
    expect(backup.seen.length).toBe(before);
  });

  it("stops at the daily request cap", async () => {
    const user = await helpers.makeUser("owner");
    process.env.AI_DAILY_REQUEST_CAP = "1";
    try {
      const r = await rt.startAgent(user, "hi", conv(), "http://x");
      expect(r.status).toBe("failed");
      expect(r.reply).toMatch(/request cap/);
    } finally {
      delete process.env.AI_DAILY_REQUEST_CAP;
    }
  });
});
