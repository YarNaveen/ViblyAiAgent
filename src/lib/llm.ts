import { aiReady, aiStructured } from "./ai";

/**
 * Small helpers for features that ask the AI for one structured answer (research reports,
 * drafts, reply decisions). They go through the provider layer in ./ai, which checks that a
 * provider is configured and the monthly budget allows it, and records the real cost.
 * Callers check `llmAvailable()` and otherwise use their rule-based fallback, which must be
 * labelled as such wherever its output is shown.
 */
export const llmAvailable = aiReady;

export type ChatTurn = { role: "user" | "assistant"; content: string };

export async function structured<T>(opts: {
  system: string;
  messages: ChatTurn[];
  schema: Record<string, unknown>;
  effort?: "low" | "medium" | "high";
  maxTokens?: number;
  ref?: string;
}): Promise<{ data: T; usage: { input: number; output: number }; model: string }> {
  const r = await aiStructured<T>({ system: opts.system, messages: opts.messages, schema: opts.schema, effort: opts.effort, maxTokens: opts.maxTokens }, opts.ref || "structured");
  return { data: r.data, usage: { input: r.usage.inputTokens, output: r.usage.outputTokens }, model: r.model };
}
