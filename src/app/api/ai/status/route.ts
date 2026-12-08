import { authed } from "@/lib/api";
import { aiStatus } from "@/lib/ai";
import { env, MODEL_PRICES } from "@/lib/config";

/**
 * Is real AI on, and why not? Never returns the key, only whether one exists.
 * Includes list prices and rough per-action estimates so the owner sees costs before enabling.
 */
export const GET = authed(async () => {
  const s = await aiStatus();
  const p = MODEL_PRICES[env.anthropicModel] || MODEL_PRICES["claude-opus-5-5"];
  const est = (inTok: number, outTok: number) => Math.round(((inTok * p.input + outTok * p.output) / 1_000_000) * 10000) / 10000;
  return {
    ...s,
    prices: { model: env.anthropicModel, inputPerMillion: p.input, outputPerMillion: p.output },
    estimates: [
      { action: "One assistant request with tools (~6k tokens in, 600 out per step, ~3 steps)", usd: est(18000, 1800) },
      { action: "Research one business (~15k in, 1.5k out)", usd: est(15000, 1500) },
      { action: "Write one personalised first message (~3k in, 600 out)", usd: est(3000, 600) },
    ],
    note: "Estimates at list price; real usage varies and is recorded per call in the cost ledger. Spending stops at the monthly budget.",
  };
});
