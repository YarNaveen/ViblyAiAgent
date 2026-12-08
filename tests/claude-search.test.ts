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

describe("free web search safeguards", () => {
  const base = { place_id: "x", name: "Kokai Salon", category: "salon", industry: "general", address: "", area: "", phone: "+91 91107 12755", website: "https://kokaisalon.in/", maps_url: "", rating: null, reviews: null, description: "", types: [], source: "groq_search" as const, demo: false, email: "hello@kokaisalon.in", source_url: "", evidence: [] };

  it("keeps only contact details that appear in the raw search results", () => {
    const kept = search.groundedOnly(base, "Kokai Salon, Hanamkonda. Call 9110712755. kokaisalon.in hello@kokaisalon.in");
    expect(kept).toMatchObject({ phone: "+91 91107 12755", website: "https://kokaisalon.in/", email: "hello@kokaisalon.in" });
    const dropped = search.groundedOnly({ ...base, phone: "91234 56789" }, "Kokai Salon, Hanamkonda, a unisex salon.");
    expect(dropped).toMatchObject({ phone: "", website: "", email: "" });
  });

  it("uses the cited page as the website only when its domain carries the business's name", () => {
    expect(search.siteFromSource("M/s K Gangadhar Jewellers", "https://www.kgangadharjewellers.in/contact_us")).toBe("https://www.kgangadharjewellers.in");
    expect(search.siteFromSource("Sri Rudra Jewellers", "https://magicpin.in/business/sri-rudra-jewellers")).toBe("");
    expect(search.siteFromSource("Sri Rudra Jewellers", "https://www.timesofindia.com/news/1")).toBe("");
  });
});

describe("free discovery stages (map listings, web search, OpenStreetMap)", () => {
  it("goes from map listings to web search to OpenStreetMap, skipping stages that fail", async () => {
    const { ai } = await import("@/lib/outreach/find-deps");
    const find = await import("@/lib/outreach/find");
    const saved = { ...ai };
    const realFetch = globalThis.fetch;
    // Nominatim (place lookup) is the only network call left; answer it locally.
    globalThis.fetch = (async () => new Response(JSON.stringify([{ boundingbox: ["17.9", "18.1", "79.5", "79.7"], display_name: "Hanamkonda" }]), { status: 200 })) as typeof fetch;
    const biz = (name: string, source: "tomtom" | "groq_search") => ({ place_id: name, name, category: "salon", industry: "general", address: "", area: "", phone: "", website: "", maps_url: "", rating: null, reviews: null, description: "", types: [], source, demo: false });
    try {
      Object.assign(ai, { tomtomConfigured: () => true, groqConfigured: () => true });
      Object.assign(ai, { tomtomPage: async () => ({ items: [biz("Map Salon", "tomtom")], more: false }), groqSearch: async () => [biz("Web Salon", "groq_search")] });
      const p1 = await find.freeSearch("salons in Hanamkonda", "salon", 20);
      expect(p1).toMatchObject({ items: [{ name: "Map Salon" }], next: "web" });
      const p2 = await find.freeSearch("salons in Hanamkonda", "salon", 20, p1.next);
      expect(p2).toMatchObject({ items: [{ name: "Web Salon" }], next: "osm:0" });
      // Map listings failing (no allowance left) falls through to web search on the same page.
      Object.assign(ai, { tomtomPage: async () => { throw new Error("allowance used"); } });
      const p3 = await find.freeSearch("salons in Warangal", "salon", 20);
      expect(p3).toMatchObject({ items: [{ name: "Web Salon" }], next: "osm:0" });
    } finally {
      Object.assign(ai, saved);
      globalThis.fetch = realFetch;
    }
  });

  it("links every business to Google Maps", async () => {
    const { googleMapsLink } = await import("@/lib/outreach/find");
    expect(googleMapsLink({ name: "Kokai Salon", address: "Hanamkonda, Telangana", area: "" })).toBe("https://www.google.com/maps/search/?api=1&query=Kokai%20Salon%2C%20Hanamkonda%2C%20Telangana");
  });
});
