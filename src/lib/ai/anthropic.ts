import Anthropic from "@anthropic-ai/sdk";
import { env, MODEL_PRICES } from "../config";
import type { AiProvider, NativeMessage, StopReason, StructuredRequest, ToolResult, TurnEvents, TurnRequest, TurnResult, Usage } from "./types";

/**
 * Claude via the official Anthropic TypeScript SDK. The key is read on the server from
 * ANTHROPIC_API_KEY (or ANTHROPIC_AUTH_TOKEN) by the SDK itself and never leaves the server.
 */
type Msg = Anthropic.Messages.MessageParam;
type Block = Anthropic.Messages.ContentBlockParam;

let client: Anthropic | null = null;
const sdk = () => (client ??= new Anthropic({ maxRetries: 3, timeout: 120_000 }));
/** Test hook: replace the SDK client with a fake. */
export function setAnthropicClient(c: Anthropic | null) {
  client = c;
}

const STOP: Record<string, StopReason> = { end_turn: "end", stop_sequence: "end", tool_use: "tool_use", max_tokens: "max_tokens", refusal: "refusal" };

function usageOf(u: Anthropic.Messages.Usage): Usage {
  return { inputTokens: u.input_tokens, outputTokens: u.output_tokens, cacheReadTokens: u.cache_read_input_tokens ?? 0, cacheWriteTokens: u.cache_creation_input_tokens ?? 0 };
}

export const anthropicProvider: AiProvider = {
  id: "anthropic",
  label: "Claude (Anthropic)",
  get model() { return env.anthropicModel; },
  configured: () => Boolean(process.env.ANTHROPIC_API_KEY?.trim() || process.env.ANTHROPIC_AUTH_TOKEN?.trim()),
  missing: () => "ANTHROPIC_API_KEY is not set on the server. Create a key in the Anthropic Console (console.anthropic.com, prepaid API credits; a claude.ai subscription does not include API use) and put it in .env.local.",
  costUsd(u) {
    const p = MODEL_PRICES[env.anthropicModel] || MODEL_PRICES["claude-opus-5-5"];
    // Cache writes (5-minute) cost 1.25x input; cache reads a model-specific fraction of input.
    return (u.inputTokens * p.input + u.cacheWriteTokens * p.input * 1.25 + u.cacheReadTokens * p.input * p.cacheRead + u.outputTokens * p.output) / 1_000_000;
  },
  userMessage: (text): NativeMessage => ({ role: "user", content: text }) satisfies Msg,
  assistantText: (text): NativeMessage => ({ role: "assistant", content: text }) satisfies Msg,
  toolResults: (results: ToolResult[]): NativeMessage => ({
    role: "user",
    content: results.map((r): Block => ({ type: "tool_result", tool_use_id: r.id, content: r.content, ...(r.isError ? { is_error: true } : {}) })),
  }) satisfies Msg,

  async turn(req: TurnRequest, events?: TurnEvents): Promise<TurnResult> {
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
      messages: req.messages as Msg[],
    }, { signal: req.signal });
    if (events?.onText) stream.on("text", (delta) => events.onText!(delta));
    const res = await stream.finalMessage();
    const toolCalls = res.content.filter((b): b is Anthropic.Messages.ToolUseBlock => b.type === "tool_use").map((b) => ({ id: b.id, name: b.name, input: b.input }));
    const text = res.content.filter((b): b is Anthropic.Messages.TextBlock => b.type === "text").map((b) => b.text).join("\n").trim();
    return {
      // Keep thinking and tool_use blocks exactly as returned.
      message: { role: "assistant", content: res.content } as unknown as NativeMessage,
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
    });
    if (res.stop_reason === "refusal") throw new Error("The AI declined this request. Please rephrase it.");
    if (res.stop_reason === "max_tokens") throw new Error("The AI response was too long. Please try a shorter request.");
    const text = res.content.filter((b): b is Anthropic.Messages.TextBlock => b.type === "text").map((b) => b.text).join("");
    return { data: JSON.parse(text) as T, usage: usageOf(res.usage), model: res.model };
  },
};
