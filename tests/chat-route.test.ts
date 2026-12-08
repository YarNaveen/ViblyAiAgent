import { beforeAll, describe, expect, it } from "vitest";
import type { AiProvider } from "@/lib/ai";

// Drives the real /api/assistant/chat route (auth, SSE streaming, agent loop, conversation memory)
// with a fake provider. No network, no cost.
let replies: string[] = [];
const fake: AiProvider = {
  id: "fake", label: "Fake (tests only)", model: "fake-1", configured: () => true, missing: () => "",
  costUsd: () => 0.001,
  userMessage: (text) => ({ role: "user", content: text }),
  assistantText: (text) => ({ role: "assistant", content: text }),
  toolResults: (results) => ({ role: "user", content: results.map((r) => ({ type: "tool_result", tool_use_id: r.id, content: r.content })) }),
  async turn(_req, events) {
    const text = replies.shift() || "ok";
    for (const w of text.split(" ")) events?.onText?.(`${w} `);
    return { message: { role: "assistant", content: text }, text, toolCalls: [], stopReason: "end", usage: { inputTokens: 10, outputTokens: 5, cacheReadTokens: 0, cacheWriteTokens: 0 }, model: "fake-1" };
  },
  async structured() { throw new Error("not used"); },
};

let POST: (req: Request, ctx: { params: Promise<Record<string, string>> }) => Promise<Response>;
let cookie = "";
let viewerCookie = "";

beforeAll(async () => {
  const helpers = await import("./helpers");
  const { createSessionToken } = await import("@/lib/auth");
  cookie = `vo_session=${createSessionToken((await helpers.makeUser("owner")).id, 0)}`;
  viewerCookie = `vo_session=${createSessionToken((await helpers.makeUser("viewer")).id, 0)}`;
  POST = (await import("@/app/api/assistant/chat/route")).POST as typeof POST;
});

async function chat(body: unknown, c = cookie) {
  const res = await POST(new Request("http://localhost:3100/api/assistant/chat", { method: "POST", headers: { "content-type": "application/json", cookie: c }, body: JSON.stringify(body) }), { params: Promise.resolve({}) });
  if (!(res.headers.get("content-type") || "").includes("text/event-stream")) return { status: res.status, events: [await res.json()] };
  const text = await res.text();
  return { status: res.status, events: text.split("\n\n").filter((b) => b.startsWith("data: ")).map((b) => JSON.parse(b.slice(6))) };
}

describe("chat endpoint", () => {
  it("requires sign-in", async () => {
    expect((await chat({ text: "hi" }, "")).status).toBe(401);
  });

  it("without AI: answers with the rule-based helper and says so", async () => {
    const { events } = await chat({ text: "what needs my attention?" });
    const done = events.find((e) => e.type === "done");
    expect(done.engine).toBe("rules");
    expect(done.notice).toMatch(/not configured/);
    expect(events[0].ai.state).toBe("not_configured");
  });

  it("with AI: streams the model's text and remembers the conversation", async () => {
    const { setTestProvider } = await import("@/lib/ai");
    const { setAiBudgetUsd } = await import("@/lib/flags");
    setTestProvider(fake);
    await setAiBudgetUsd(5);
    replies = ["Noted: we focus on Nizamabad."];
    const first = await chat({ text: "We focus on Nizamabad." });
    const conversationId = first.events[0].conversationId;
    expect(first.events.filter((e) => e.type === "text").length).toBeGreaterThan(1);
    const done = first.events.find((e) => e.type === "done");
    expect(done.engine).toBe("ai");
    expect(done.reply).toBe("Noted: we focus on Nizamabad.");

    const { all } = await import("@/lib/db");
    replies = ["Nizamabad."];
    await chat({ text: "Which city?", conversationId });
    const turns = await all<{ role: string; engine: string }>("SELECT role, engine FROM chat_turns WHERE conversation_id = ? ORDER BY created_at", conversationId);
    expect(turns.map((t) => t.role)).toEqual(["user", "assistant", "user", "assistant"]);
    expect(turns.every((t) => t.engine === "fake")).toBe(true);
    setTestProvider(null);
    await setAiBudgetUsd(0);
  });

  it("a viewer can't approve or reject requests from the chat", async () => {
    const { events } = await chat({ text: "approve ap_abcdef123456" }, viewerCookie);
    expect(events.find((e) => e.type === "done").reply).toMatch(/can't approve/);
  });
});
