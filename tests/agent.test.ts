import { beforeAll, describe, expect, it } from "vitest";
import type Anthropic from "@anthropic-ai/sdk";

// Pretend a key exists so Claude mode can switch on; the SDK client is replaced by a fake, so
// nothing ever reaches the real API.
process.env.ANTHROPIC_API_KEY = "test-not-a-real-key";

type Reply = { content: unknown[]; stop_reason: string };
const queue: Reply[] = [];
const calls: { tools: { name: string }[]; messages: unknown[] }[] = [];
const fake = {
  messages: {
    create: async (req: { tools: { name: string }[]; messages: unknown[] }) => {
      calls.push(JSON.parse(JSON.stringify(req)));
      const r = queue.shift();
      if (!r) throw new Error("no fake reply queued");
      return { ...r, usage: { input_tokens: 100, output_tokens: 20 } };
    },
  },
} as unknown as Anthropic;

let mod: typeof import("@/lib/agent/runtime");
let helpers: typeof import("./helpers");
let db: typeof import("@/lib/db");

beforeAll(async () => {
  (await import("@/lib/llm")).setAnthropicClient(fake);
  await (await import("@/lib/flags")).setAiBudgetUsd(5);
  mod = await import("@/lib/agent/runtime");
  helpers = await import("./helpers");
  db = await import("@/lib/db");
});

const text = (t: string): Reply => ({ content: [{ type: "text", text: t }], stop_reason: "end_turn" });
const use = (name: string, input: unknown, id = "tu_" + Math.random().toString(36).slice(2, 8)): Reply => ({ content: [{ type: "tool_use", id, name, input }], stop_reason: "tool_use" });

describe("agent runtime", () => {
  it("runs read tools and returns Claude's answer, recording cost", async () => {
    const user = await helpers.makeUser("owner");
    queue.push(use("get_status", {}), text("You have 0 vendors."));
    const r = await mod.startAgent(user, "how are we doing?", [], "http://x");
    expect(r.reply).toBe("You have 0 vendors.");
    expect(r.pending).toEqual([]);
    expect(await db.count("SELECT COUNT(*) n FROM cost_ledger WHERE provider='anthropic'")).toBeGreaterThan(0);
  });

  it("only offers tools the person's role allows", async () => {
    const viewer = await helpers.makeUser("viewer");
    queue.push(text("ok"));
    await mod.startAgent(viewer, "hi", [], "http://x");
    const names = calls[calls.length - 1].tools.map((t) => t.name);
    expect(names).not.toContain("request_send");
    expect(names).not.toContain("start_discovery");
  });

  it("rejects invalid tool input without running it", async () => {
    const user = await helpers.makeUser("owner");
    queue.push(use("request_send", { message_ids: [] }), text("Sorry."));
    const r = await mod.startAgent(user, "send", [], "http://x");
    expect(r.pending).toEqual([]);
    const last = calls[calls.length - 1].messages.at(-1) as { content: { is_error?: boolean; content: string }[] };
    expect(last.content[0].is_error).toBe(true);
    expect(last.content[0].content).toMatch(/INVALID_INPUT/);
  });

  it("pauses for approval before sending, and a rejection sends nothing", async () => {
    const user = await helpers.makeUser("owner");
    const l = await helpers.makeLead();
    const m = await helpers.makeDraft(l);
    queue.push(use("request_send", { message_ids: [m], reason: "first contact" }));
    const r = await mod.startAgent(user, "send the draft", [], "http://x");
    expect(r.pending).toHaveLength(1);
    expect((await db.get<{ status: string }>("SELECT status FROM lead_messages WHERE id = ?", m))?.status).toBe("draft");

    queue.push(text("Okay, not sent."));
    const res = await mod.decideAndResume(user, r.pending[0].approvalId, "rejected", "http://x");
    expect(res.reply).toBe("Okay, not sent.");
    expect((await db.get<{ status: string }>("SELECT status FROM lead_messages WHERE id = ?", m))?.status).toBe("draft");
    // The rejection is reported to Claude as a rejection, never as success.
    const resumed = calls[calls.length - 1].messages.at(-1) as { content: { content: string }[] };
    expect(resumed.content.at(-1)?.content).toMatch(/rejected/);
  });

  it("an approval can be decided only once", async () => {
    const user = await helpers.makeUser("owner");
    const l = await helpers.makeLead();
    const m = await helpers.makeDraft(l);
    queue.push(use("request_send", { message_ids: [m], reason: "x" }));
    const r = await mod.startAgent(user, "send", [], "http://x");
    queue.push(text("Approved, but sending is off."));
    await mod.decideAndResume(user, r.pending[0].approvalId, "approved", "http://x");
    // Approved while sending is off: queued, not sent.
    expect((await db.get<{ status: string }>("SELECT status FROM lead_messages WHERE id = ?", m))?.status).toBe("approved");
    const again = await mod.decideAndResume(user, r.pending[0].approvalId, "approved", "http://x");
    expect(again.reply).toMatch(/already handled/);
  });

  it("falls back when the AI budget is used up", async () => {
    const user = await helpers.makeUser("owner");
    await (await import("@/lib/flags")).setAiBudgetUsd(0.000001);
    const r = await mod.startAgent(user, "hi", [], "http://x");
    expect(r.reply).toMatch(/budget/);
    await (await import("@/lib/flags")).setAiBudgetUsd(5);
  });
});
