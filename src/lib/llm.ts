import Anthropic from "@anthropic-ai/sdk";
import { env, MODEL_PRICES } from "./config";
import { recordCost } from "./costs";
import { aiEnabled } from "./flags";

/**
 * Claude access for every AI feature, via the official SDK with JSON-schema structured outputs.
 * Zero-cost by default: callers check `llmAvailable()` (key + monthly budget above $0) and use
 * their free template logic otherwise. Every call's real token usage goes into the cost ledger.
 */
let client: Anthropic | null = null;
export function anthropic() {
  if (!client) client = new Anthropic();
  return client;
}
/** Test hook: replace the SDK client. */
export function setAnthropicClient(c: Anthropic | null) {
  client = c;
}

export const llmAvailable = () => aiEnabled();

export type ChatTurn = { role: "user" | "assistant"; content: string };

/** USD cost of a call at list price for the configured model. */
export function llmCostUsd(usage: { input: number; output: number; cacheRead?: number }, model = env.anthropicModel) {
  const p = MODEL_PRICES[model] || MODEL_PRICES["claude-opus-5-5"];
  return (usage.input * p.input + usage.output * p.output + (usage.cacheRead || 0) * p.input * 0.05) / 1_000_000;
}

export async function recordUsage(u: { input_tokens: number; output_tokens: number; cache_read_input_tokens?: number | null; cache_creation_input_tokens?: number | null }, ref: string) {
  const usage = { input: u.input_tokens + (u.cache_creation_input_tokens || 0) * 1.25, output: u.output_tokens, cacheRead: u.cache_read_input_tokens || 0 };
  await recordCost("anthropic", "tokens", u.input_tokens + u.output_tokens + usage.cacheRead, llmCostUsd(usage), { estimated: false, ref });
}

export async function structured<T>(opts: {
  system: string;
  messages: ChatTurn[];
  schema: Record<string, unknown>;
  effort?: "low" | "medium" | "high";
  maxTokens?: number;
  ref?: string;
}): Promise<{ data: T; usage: { input: number; output: number } }> {
  if (!(await llmAvailable())) throw new Error("AI is in free template mode");
  const response = await anthropic().beta.messages.create({
    model: env.anthropicModel,
    max_tokens: opts.maxTokens ?? 16000,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    system: [{ type: "text", text: opts.system, cache_control: { type: "ephemeral" } }],
    messages: opts.messages.map((m) => ({ role: m.role, content: m.content })),
    output_config: { effort: opts.effort ?? "medium", format: { type: "json_schema", schema: opts.schema } },
  });
  await recordUsage(response.usage, opts.ref || "structured");
  if (response.stop_reason === "refusal") {
    throw new Error("The AI declined this request. Please rephrase it.");
  }
  if (response.stop_reason === "max_tokens") {
    throw new Error("The AI response was too long. Please try a shorter request.");
  }
  let text = "";
  for (const block of response.content) if (block.type === "text") text += block.text;
  return {
    data: JSON.parse(text) as T,
    usage: { input: response.usage.input_tokens, output: response.usage.output_tokens },
  };
}
