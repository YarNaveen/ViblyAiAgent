import Anthropic from "@anthropic-ai/sdk";
import { env, MODEL_PRICES } from "../config";
import { withBackoff } from "./retry";
import type { AiProvider, ChatItem, ProviderTurn, StopReason, StructuredRequest, TurnEvents, TurnRequest, Usage } from "./types";

/**
 * Claude via the official Anthropic TypeScript SDK. The key is read on the server from
 * ANTHROPIC_API_KEY (or ANTHROPIC_AUTH_TOKEN) by the SDK itself and never leaves the server.
 */
type Msg = Anthropic.Messages.MessageParam;
type Block = Anthropic.Messages.ContentBlockParam;

let client: Anthropic | null = null;
const sdk = () => (client ??= new Anthropic({ maxRetries: 2, timeout: 120_000 }));
/** Test hook: replace the SDK client with a fake. */
export function setAnthropicClient(c: Anthropic | null) {
  client = c;
}

const STOP: Record<string, StopReason> = { end_turn: "end", stop_sequence: "end", tool_use: "tool_use", max_tokens: "max_tokens", refusal: "refusal" };

function usageOf(u: Anthropic.Messages.Usage): Usage {
  return { inputTokens: u.input_tokens, outputTokens: u.output_tokens, cacheReadTokens: u.cache_read_input_tokens ?? 0, cacheWriteTokens: u.cache_creation_input_tokens ?? 0 };
}

/** Neutral history -> Claude messages (consecutive turns of one role are merged). */
export function toAnthropicMessages(items: ChatItem[]): Msg[] {
  const out: Msg[] = [];
  const add = (role: "user" | "assistant", blocks: Block[]) => {
    const last = out[out.length - 1];
    if (last && last.role === role) last.content = [...(typeof last.content === "string" ? [{ type: "text" as const, text: last.content }] : last.content), ...blocks];
    else out.push({ role, content: blocks });
  };
  for (const m of items) {
    if (m.role === "user") add("user", [{ type: "text", text: m.text }]);
    else if (m.role === "assistant") {
      if (m.native?.provider === "anthropic" && Array.isArray(m.native.data)) add("assistant", m.native.data as Block[]);
      else add("assistant", [...(m.text ? [{ type: "text" as const, text: m.text }] : []), ...m.toolCalls.map((c) => ({ type: "tool_use" as const, id: c.id.replace(/[^a-zA-Z0-9_-]/g, "_"), name: c.name, input: c.input ?? {} }))]);
    } else add("user", m.results.map((r): Block => ({ type: "tool_result", tool_use_id: r.id.replace(/[^a-zA-Z0-9_-]/g, "_"), content: r.content, ...(r.isError ? { is_error: true } : {}) })));
  }
  return out;
}

export const anthropicProvider: AiProvider = {
  id: "anthropic",
  label: "Claude (Anthropic)",
  get model() { return env.anthropicModel; },
  free: () => false,
  configured: () => Boolean(process.env.ANTHROPIC_API_KEY?.trim() || process.env.ANTHROPIC_AUTH_TOKEN?.trim()),
  missing: () => "ANTHROPIC_API_KEY is not set on the server. Create a key in the Anthropic Console (console.anthropic.com, prepaid API credits; a claude.ai subscription does not include API use) and put it in .env.local.",
  costUsd(u) {
    const p = MODEL_PRICES[env.anthropicModel] || MODEL_PRICES["claude-opus-5-5"];
    // Cache writes (5-minute) cost 1.25x input; cache reads a model-specific fraction of input.
    return (u.inputTokens * p.input + u.cacheWriteTokens * p.input * 1.25 + u.cacheReadTokens * p.input * p.cacheRead + u.outputTokens * p.output) / 1_000_000;
  },
  async turn(req: TurnRequest, events?: TurnEvents): Promise<ProviderTurn> {
    const stream = sdk().messages.stream({
      model: env.anthropicModel,
      max_tokens: req.maxTokens ?? 16000,
      thinking: { type: "adaptive" },
      output_config: { effort: req.effort ?? "medium" },
      // The system prompt and tool list stay identical for a whole run: that keeps the prompt cache
      // warm and keeps earlier thinking blocks valid.
      system: [{ type: "text", text: req.system, cache_control: { type: "ephemeral" } }],
      tools: req.tools.map((t) => ({ name: t.name, description: t.description, input_schema: t.jsonSchema as Anthropic.Messages.Tool.InputSchema, strict: true, eager_input_streaming: true })),
      tool_choice: { type: "auto" },
      messages: toAnthropicMessages(req.messages),
    }, { signal: req.signal });
    if (events?.onText) stream.on("text", (delta) => events.onText!(delta));
    const res = await withBackoff("Claude", () => stream.finalMessage(), { signal: req.signal, attempts: 1 });
    const toolCalls = res.content.filter((b): b is Anthropic.Messages.ToolUseBlock => b.type === "tool_use").map((b) => ({ id: b.id, name: b.name, input: b.input }));
    const text = res.content.filter((b): b is Anthropic.Messages.TextBlock => b.type === "text").map((b) => b.text).join("\n").trim();
    return {
      // Keep thinking and tool_use blocks exactly as returned.
      native: res.content,
      text, toolCalls, stopReason: STOP[res.stop_reason ?? ""] ?? "other", usage: usageOf(res.usage), model: res.model,
    };
  },

  async structured<T>(req: StructuredRequest) {
    const res = await sdk().messages.create({
      model: env.anthropicModel,
      max_tokens: req.maxTokens ?? 16000,
      system: [{ type: "text", text: req.system, cache_control: { type: "ephemeral" } }],
      messages: req.messages.map((m) => ({ role: m.role, content: m.content })),
      output_config: { effort: req.effort ?? "medium", format: { type: "json_schema", schema: req.schema } },
    }, { signal: req.signal });
    if (res.stop_reason === "refusal") throw new Error("The AI declined this request. Please rephrase it.");
    if (res.stop_reason === "max_tokens") throw new Error("The AI response was too long. Please try a shorter request.");
    const text = res.content.filter((b): b is Anthropic.Messages.TextBlock => b.type === "text").map((b) => b.text).join("");
    return { data: JSON.parse(text) as T, usage: usageOf(res.usage), model: res.model };
  },
};
