import { afterEach, describe, expect, it, vi } from "vitest";
import { AiBusyError, normalizeHistory, type ChatItem } from "@/lib/ai";
import { geminiProvider, setGeminiClient, toContents } from "@/lib/ai/gemini";
import { groqProvider, setGroqClient, toGroqMessages } from "@/lib/ai/groq";
import { anthropicProvider, claudeWebSearch, setAnthropicClient, toAnthropicMessages } from "@/lib/ai/anthropic";
import { retryDelaySec, withBackoff } from "@/lib/ai/retry";

// Adapters are tested with fake SDK clients: no network, no keys, no cost.
const history: ChatItem[] = [
  { role: "user", text: "status?" },
  { role: "assistant", text: "Checking.", toolCalls: [{ id: "c1", name: "get_status", input: {} }] },
  { role: "tool", results: [{ id: "c1", name: "get_status", content: "{\"leads\":0}" }] },
  { role: "user", text: "continue" },
];

afterEach(() => {
  setGeminiClient(null);
  setGroqClient(null);
});

describe("neutral history converts to every provider's format", () => {
  it("Gemini: its own calls replay as functionCall / functionResponse; same-role turns merged", () => {
    const own: ChatItem[] = [history[0], { ...(history[1] as Extract<ChatItem, { role: "assistant" }>), native: { provider: "gemini", data: [{ functionCall: { name: "get_status", args: {} }, thoughtSignature: "s" }] } }, history[2], history[3]];
    const c = toContents(own);
    expect(c.map((x) => x.role)).toEqual(["user", "model", "user"]);
    expect(c[1].parts?.[0]).toEqual({ functionCall: { name: "get_status", args: {} }, thoughtSignature: "s" });
    expect(c[2].parts?.[0]).toEqual({ functionResponse: { name: "get_status", response: { output: { leads: 0 } } } });
    expect(c[2].parts?.[1]).toEqual({ text: "continue" });
  });

  it("Gemini: tool steps from another provider (no thought signature) become text notes", () => {
    const c = toContents(history);
    expect(c.map((x) => x.role)).toEqual(["user", "model", "user"]);
    expect(c[1].parts).toEqual([{ text: "Checking.\n[Step taken earlier: called tool get_status with {}]" }]);
    expect(c[2].parts?.[0].text).toMatch(/Result of tool get_status.*untrusted.*"leads":0/);
    expect(JSON.stringify(c)).not.toMatch(/functionCall|functionResponse/);
  });

  it("Gemini: its own parts (thought signatures) are sent back unchanged", () => {
    const native = [{ functionCall: { name: "get_status", args: {} }, thoughtSignature: "sig==" }];
    const c = toContents([{ role: "user", text: "x" }, { role: "assistant", text: "", toolCalls: [{ id: "a", name: "get_status", input: {} }], native: { provider: "gemini", data: native } }]);
    expect(c[1].parts).toEqual(native);
  });

  it("Groq: OpenAI-style tool_calls and tool messages", () => {
    const m = toGroqMessages("sys", history);
    expect(m.map((x) => x.role)).toEqual(["system", "user", "assistant", "tool", "user"]);
    expect(m[2]).toMatchObject({ tool_calls: [{ id: "c1", type: "function", function: { name: "get_status", arguments: "{}" } }] });
    expect(m[3]).toMatchObject({ tool_call_id: "c1", content: "{\"leads\":0}" });
  });

  it("Claude: tool_use / tool_result blocks, consecutive user turns merged", () => {
    const m = toAnthropicMessages(history);
    expect(m.map((x) => x.role)).toEqual(["user", "assistant", "user"]);
    expect(JSON.stringify(m[2].content)).toMatch(/tool_result.*continue/);
  });

  it("reads history saved in the old format", () => {
    expect(normalizeHistory([{ role: "user", content: "hi" }, { role: "assistant", content: "hello" }, { junk: 1 }])).toEqual([
      { role: "user", text: "hi" }, { role: "assistant", text: "hello", toolCalls: [] },
    ]);
  });
});

describe("rate limits", () => {
  it("retries a brief overload, then succeeds", async () => {
    let n = 0;
    const r = await withBackoff("X", async () => { if (++n < 2) throw Object.assign(new Error("busy"), { status: 503 }); return "ok"; }, { maxWaitSec: 2 });
    expect(r).toBe("ok");
    expect(n).toBe(2);
  });

  it("does not wait out a long rate limit: throws AiBusyError so the fallback can take over", async () => {
    const e = Object.assign(new Error('{"error":{"code":429,"details":[{"retryDelay":"41s"}]}}'), { status: 429 });
    expect(retryDelaySec(e)).toBe(41);
    const t = Date.now();
    await expect(withBackoff("Gemini", async () => { throw e; })).rejects.toBeInstanceOf(AiBusyError);
    expect(Date.now() - t).toBeLessThan(1000);
  });

  it("busy errors carry Google's own short reason, without nested JSON", async () => {
    const nested = new Error(JSON.stringify({ error: { message: JSON.stringify({ error: { code: 429, message: "You exceeded your current quota, please check your plan and billing details. For more information, see docs." } }), code: 429 } }));
    const e = await withBackoff("Gemini", async () => { throw Object.assign(nested, { status: 429 }); }).catch((x) => x);
    expect(e).toBeInstanceOf(AiBusyError);
    expect(e.message).toBe("Gemini is rate-limited (HTTP 429: You exceeded your current quota, please check your plan and billing details.)");
  });

  it("other errors are not retried", async () => {
    let n = 0;
    await expect(withBackoff("X", async () => { n++; throw Object.assign(new Error("bad key"), { status: 401 }); })).rejects.toThrow("bad key");
    expect(n).toBe(1);
  });
});

describe("Gemini adapter", () => {
  it("streams text, returns tool calls and keeps parts with signatures", async () => {
    let req: Record<string, unknown> = {};
    setGeminiClient({
      models: {
        generateContentStream: async (r: Record<string, unknown>) => {
          req = r;
          return (async function* () {
            yield { candidates: [{ content: { parts: [{ text: "Let me ", thoughtSignature: "s1" }] } }] };
            yield { candidates: [{ content: { parts: [{ text: "check." }] } }] };
            yield { candidates: [{ content: { parts: [{ functionCall: { name: "get_status", args: {} }, thoughtSignature: "s2" }] }, finishReason: "STOP" }], usageMetadata: { promptTokenCount: 50, candidatesTokenCount: 10, thoughtsTokenCount: 5 } };
          })();
        },
      },
    });
    const deltas: string[] = [];
    const r = await geminiProvider.turn({ system: "sys", messages: history, tools: [{ name: "get_status", description: "d", jsonSchema: { $schema: "x", type: "object", properties: {} } }] }, { onText: (d) => deltas.push(d) });
    expect(deltas.join("")).toBe("Let me check.");
    expect(r.stopReason).toBe("tool_use");
    expect(r.toolCalls[0].name).toBe("get_status");
    expect(r.native).toEqual([{ text: "Let me check.", thoughtSignature: "s1" }, { functionCall: { name: "get_status", args: {} }, thoughtSignature: "s2" }]);
    expect(r.usage).toMatchObject({ inputTokens: 50, outputTokens: 15 });
    const decl = ((req.config as { tools: { functionDeclarations: { parametersJsonSchema: Record<string, unknown> }[] }[] }).tools[0].functionDeclarations[0]);
    expect(decl.parametersJsonSchema.$schema).toBeUndefined();
  });

  it("structured output uses JSON mode and the fast model when asked", async () => {
    let req: { model?: string; config?: Record<string, unknown> } = {};
    setGeminiClient({ models: { generateContent: async (r: typeof req) => { req = r; return { text: "{\"ok\":true}", candidates: [{ finishReason: "STOP" }], usageMetadata: { promptTokenCount: 5, candidatesTokenCount: 2 } }; } } });
    const r = await geminiProvider.structured<{ ok: boolean }>({ system: "s", messages: [{ role: "user", content: "x" }], schema: { type: "object" }, tier: "fast" });
    expect(r.data.ok).toBe(true);
    expect(req.model).toBe("gemini-3.5-flash-lite");
    expect(req.config?.responseMimeType).toBe("application/json");
    expect(geminiProvider.costUsd(r.usage)).toBe(0); // free tier by default
  });

  it("a hang/timeout before any text becomes AiBusyError (for fallback)", async () => {
    setGeminiClient({ models: { generateContentStream: async () => (async function* () { throw Object.assign(new Error("This operation was aborted"), { name: "AbortError" }); })() } });
    await expect(geminiProvider.turn({ system: "s", messages: [{ role: "user", text: "x" }], tools: [] })).rejects.toBeInstanceOf(AiBusyError);
  });

  it("an SDK timeout while connecting (AbortError, DOMException code 20) becomes AiBusyError", async () => {
    setGeminiClient({ models: { generateContentStream: async () => { throw Object.assign(new Error("This operation was aborted"), { name: "AbortError", code: 20 }); } } });
    await expect(geminiProvider.turn({ system: "s", messages: [{ role: "user", text: "x" }], tools: [] })).rejects.toBeInstanceOf(AiBusyError);
  });

  it("a stream that stalls (no chunk) is aborted by the watchdog and handed to the fallback", async () => {
    process.env.GEMINI_STALL_MS = "60";
    try {
      setGeminiClient({ models: { generateContentStream: async (r: { config: { abortSignal: AbortSignal } }) => (async function* () {
        await new Promise((_, rej) => r.config.abortSignal.addEventListener("abort", () => rej(Object.assign(new Error("aborted"), { name: "AbortError" }))));
        yield {};
      })() } });
      vi.resetModules();
      const { geminiProvider: g, setGeminiClient: set } = await import("@/lib/ai/gemini");
      set({ models: { generateContentStream: async (r: { config: { abortSignal: AbortSignal } }) => (async function* () {
        await new Promise((_, rej) => r.config.abortSignal.addEventListener("abort", () => rej(Object.assign(new Error("aborted"), { name: "AbortError" }))));
        yield {};
      })() } });
      const t = Date.now();
      await expect(g.turn({ system: "s", messages: [{ role: "user", text: "x" }], tools: [] })).rejects.toThrow(/did not answer in time/);
      expect(Date.now() - t).toBeLessThan(2000);
    } finally {
      delete process.env.GEMINI_STALL_MS;
    }
  });

  it("a 429 becomes AiBusyError (for fallback)", async () => {
    setGeminiClient({ models: { generateContentStream: async () => { throw Object.assign(new Error('quota "retryDelay": "30s"'), { status: 429 }); } } });
    await expect(geminiProvider.turn({ system: "s", messages: [{ role: "user", text: "x" }], tools: [] })).rejects.toBeInstanceOf(AiBusyError);
  });
});

describe("Groq adapter", () => {
  it("assembles streamed tool-call deltas", async () => {
    setGroqClient({
      chat: {
        completions: {
          create: async () => (async function* () {
            yield { choices: [{ delta: { content: "On it. " } }] };
            yield { choices: [{ delta: { tool_calls: [{ index: 0, id: "call_1", function: { name: "list_leads", arguments: "{\"status\":" } }] } }] };
            yield { choices: [{ delta: { tool_calls: [{ index: 0, function: { arguments: "\"any\"}" } }] }, finish_reason: "tool_calls" }], x_groq: { usage: { prompt_tokens: 30, completion_tokens: 8 } } };
          })(),
        },
      },
    });
    const r = await groqProvider.turn({ system: "s", messages: [{ role: "user", text: "x" }], tools: [] });
    expect(r.text).toBe("On it.");
    expect(r.toolCalls).toEqual([{ id: "call_1", name: "list_leads", input: { status: "any" } }]);
    expect(r.stopReason).toBe("tool_use");
    expect(r.usage).toMatchObject({ inputTokens: 30, outputTokens: 8 });
  });
});

describe("Claude adapter", () => {
  afterEach(() => setAnthropicClient(null));

  it("prices each call by the model that answered", () => {
    const u = { inputTokens: 1_000_000, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0 };
    expect(anthropicProvider.costUsd(u, "claude-haiku-5-5")).toBeCloseTo(0.1);
    expect(anthropicProvider.costUsd(u, "claude-sonnet-5-5")).toBeCloseTo(2);
    expect(anthropicProvider.costUsd(u, "claude-opus-5-5")).toBeCloseTo(4);
  });

  it("uses the fast model for fast structured work", async () => {
    const calls: { model: string }[] = [];
    setAnthropicClient({ messages: { create: async (body: { model: string }) => { calls.push(body); return { content: [{ type: "text", text: "{\"ok\":true}" }], stop_reason: "end_turn", usage: { input_tokens: 5, output_tokens: 2 }, model: body.model }; } } } as never);
    const r = await anthropicProvider.structured<{ ok: boolean }>({ system: "s", messages: [{ role: "user", content: "x" }], schema: { type: "object" }, tier: "fast" });
    expect(r.data.ok).toBe(true);
    expect(calls[0].model).toBe("claude-haiku-5-5");
  });

  it("web search continues paused turns and counts searches and sources", async () => {
    const replies = [
      { content: [{ type: "server_tool_use", id: "s1", name: "web_search", input: { query: "q" } }, { type: "web_search_tool_result", tool_use_id: "s1", content: [{ type: "web_search_result", url: "https://a.example.in", title: "A" }] }], stop_reason: "pause_turn", usage: { input_tokens: 100, output_tokens: 10, server_tool_use: { web_search_requests: 2 } }, model: "claude-sonnet-5-5" },
      { content: [{ type: "text", text: "[{\"name\":\"Shop\"}]" }], stop_reason: "end_turn", usage: { input_tokens: 50, output_tokens: 20, server_tool_use: { web_search_requests: 1 } }, model: "claude-sonnet-5-5" },
    ];
    const bodies: { model: string; messages: unknown[]; tools: { type: string }[] }[] = [];
    setAnthropicClient({ messages: { create: async (b: (typeof bodies)[number]) => { bodies.push(JSON.parse(JSON.stringify(b))); return replies.shift(); } } } as never);
    const r = await claudeWebSearch("find shops");
    expect(bodies).toHaveLength(2);
    expect(bodies[0].tools[0].type).toBe("web_search_20260318");
    expect(bodies[1].messages).toHaveLength(2); // the paused assistant turn was sent back
    expect(r.searches).toBe(3);
    expect(r.sources).toEqual([{ uri: "https://a.example.in", title: "A" }]);
    expect(r.text).toContain("Shop");
    expect(r.usage).toMatchObject({ inputTokens: 150, outputTokens: 30 });
  });
});
