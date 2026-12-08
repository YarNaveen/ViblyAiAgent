import { authed } from "@/lib/api";
import { aiStatus } from "@/lib/ai";
import { MODEL_PRICES } from "@/lib/config";

/**
 * Is real AI on, and why not? Never returns the key, only whether one exists.
 * Includes the active model's prices and rough per-action estimates, so the owner sees costs
 * before anything is spent (on a free tier every estimate is $0).
 */
export const GET = authed(async () => {
  const s = await aiStatus();
  const p = MODEL_PRICES[s.model] || { input: 0, output: 0, cacheRead: 0 };
  const est = (inTok: number, outTok: number) => (s.free ? 0 : Math.round(((inTok * p.input + outTok * p.output) / 1_000_000) * 10000) / 10000);
  return {
    ...s,
    prices: { model: s.model, inputPerMillion: s.free ? 0 : p.input, outputPerMillion: s.free ? 0 : p.output },
    estimates: [
      { action: "One assistant request with tools (~6k tokens in, 600 out per step, ~3 steps)", usd: est(18000, 1800) },
      { action: "Research one business (~15k in, 1.5k out)", usd: est(15000, 1500) },
      { action: "Write one personalised first message (~3k in, 600 out)", usd: est(3000, 600) },
      { action: "One Google Search discovery batch (~2k in, 3k out)", usd: est(2000, 3000) },
    ],
    note: s.free
      ? `Free tier: calls cost $0. They are limited by the provider's free quota (per minute and per day) and by this app's cap of ${s.dailyCap} AI requests a day. When Gemini is rate-limited, the next step runs on the fallback.`
      : "Estimates at list price; real usage varies and is recorded per call in the cost ledger. Spending stops at the monthly budget.",
  };
});
