import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { setAnthropicClient } from "@/lib/ai/anthropic";

// Claude web-search discovery with a fake SDK client: no network, no key, no cost.
let search: typeof import("@/lib/outreach/gemini-search");
let flags: typeof import("@/lib/flags");
let db: typeof import("@/lib/db");

beforeAll(async () => {
  search = await import("@/lib/outreach/gemini-search");
  flags = await import("@/lib/flags");
  db = await import("@/lib/db");
});

afterEach(() => {
  setAnthropicClient(null);
  delete process.env.ANTHROPIC_API_KEY;
});

const answer = JSON.stringify([
  { name: "Sri Lakshmi Jewellers", category: "jewellery shop", address: "Main Road, Nizamabad", phone: "+91 98480 12345", website: "https://srilakshmijewellers.in", email: "info@srilakshmijewellers.in", source_url: "https://directory.example.in/sri-lakshmi" },
  { name: "Sri Lakshmi Jewellers", address: "Main Road, Nizamabad" },
  { name: "Fake Phone Co", phone: "123", website: "https://facebook.com/fakephone", email: "you@example.com" },
]);

function fakeClaude(calls: unknown[]) {
  setAnthropicClient({
    messages: {
      create: async (b: unknown) => {
        calls.push(b);
        return { content: [{ type: "web_search_tool_result", tool_use_id: "s1", content: [{ type: "web_search_result", url: "https://directory.example.in/sri-lakshmi", title: "Directory" }] }, { type: "text", text: answer }], stop_reason: "end_turn", usage: { input_tokens: 2000, output_tokens: 500, server_tool_use: { web_search_requests: 2 } }, model: "claude-sonnet-5-5" };
      },
    },
  } as never);
}

describe("Claude web search discovery", () => {
  it("refuses without a budget and makes no paid call", async () => {
    process.env.ANTHROPIC_API_KEY = "test-not-a-real-key";
    const calls: unknown[] = [];
    fakeClaude(calls);
    await flags.setAiBudgetUsd(0);
    await expect(search.claudeSearch("jewellery shops in Nizamabad", "jewellery", 5)).rejects.toThrow(/budget is \$0/);
    expect(calls).toHaveLength(0);
  });

  it("returns only plausible, de-duplicated, unverified leads and records tokens plus search fees", async () => {
    process.env.ANTHROPIC_API_KEY = "test-not-a-real-key";
    const calls: unknown[] = [];
    fakeClaude(calls);
    await flags.setAiBudgetUsd(5);
    const items = await search.claudeSearch("jewellery shops in Warangal", "jewellery", 5);
    expect(calls).toHaveLength(1);
    expect(items.map((b) => b.name)).toEqual(["Sri Lakshmi Jewellers", "Fake Phone Co"]);
    expect(items[0]).toMatchObject({ source: "claude_search", phone: "+91 98480 12345", email: "info@srilakshmijewellers.in", source_url: "https://directory.example.in/sri-lakshmi", demo: false });
    // Implausible contacts are dropped, never guessed.
    expect(items[1]).toMatchObject({ phone: "", website: "", email: "" });
    const fees = await db.get<{ quantity: number; usd: number }>("SELECT quantity, usd FROM cost_ledger WHERE provider = 'anthropic' AND unit = 'web_search' AND ref = 'discovery.claude_search'");
    expect(fees).toMatchObject({ quantity: 2 });
    expect(Number(fees!.usd)).toBeCloseTo(0.02);
    expect(await db.count("SELECT COUNT(*) n FROM cost_ledger WHERE provider = 'anthropic' AND unit = 'tokens' AND ref = 'discovery.claude_search'")).toBe(1);
    // Search fees count toward this month's AI spend.
    expect(await flags.aiSpentThisMonth()).toBeGreaterThanOrEqual(0.02);
    await flags.setAiBudgetUsd(0);
  });
});
