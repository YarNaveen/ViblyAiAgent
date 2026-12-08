import Anthropic from "@anthropic-ai/sdk";
import { env, MODEL_PRICES } from "../config";
import { withBackoff } from "./retry";
import type { AiProvider, ChatItem, ProviderTurn, StopReason, StructuredRequest, TurnEvents, TurnRequest, Usage } from "./types";

/**
 * Claude via the official Anthropic TypeScript SDK. The key is read on the server from
 * ANTHROPIC_API_KEY (or ANTHROPIC_AUTH_TOKEN) by the SDK itself and never leaves the server.
 *
 *  - main model (agent turns, drafts): ANTHROPIC_MODEL, default claude-opus-5-5
 *  - fast model (classification, research, reply triage): ANTHROPIC_FAST_MODEL, default claude-haiku-5-5
 *  - web search model (business discovery): ANTHROPIC_SEARCH_MODEL, default claude-sonnet-5-5
 * Claude is paid: it runs only while the owner's monthly AI budget has money left.
 */
export const claudeFastModel = () => process.env.ANTHROPIC_FAST_MODEL?.trim() || "claude-haiku-5-5";
export const claudeSearchModel = () => process.env.ANTHROPIC_SEARCH_MODEL?.trim() || "claude-sonnet-5-5";
/** Web search is billed per search on top of tokens: $10 per 1,000 searches. */
export const WEB_SEARCH_USD = 0.01;
type Msg = Anthropic.Messages.MessageParam;
type Block = Anthropic.Messages.ContentBlockParam;

let client: Anthropic | null = null;
const sdk = () => (client ??= new Anthropic({ maxRetries: 2, timeout: 120_000 }));
/** The shared client (server only), e.g. for the free models.list health check. */
export const anthropicSdk = () => sdk();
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
  costUsd(u, model) {
    const p = MODEL_PRICES[model || env.anthropicModel] || MODEL_PRICES[env.anthropicModel] || MODEL_PRICES["claude-opus-5-5"];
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
    const fast = req.tier === "fast";
    const res = await withBackoff("Claude", () => sdk().messages.create({
      model: fast ? claudeFastModel() : env.anthropicModel,
      max_tokens: req.maxTokens ?? 16000,
      system: [{ type: "text", text: req.system, cache_control: { type: "ephemeral" } }],
      messages: req.messages.map((m) => ({ role: m.role, content: m.content })),
      output_config: fast ? { format: { type: "json_schema", schema: req.schema } } : { effort: req.effort ?? "medium", format: { type: "json_schema", schema: req.schema } },
    }, { signal: req.signal }), { signal: req.signal, attempts: 1 });
    if (res.stop_reason === "refusal") throw new Error("The AI declined this request. Please rephrase it.");
    if (res.stop_reason === "max_tokens") throw new Error("The AI response was too long. Please try a shorter request.");
    const text = res.content.filter((b): b is Anthropic.Messages.TextBlock => b.type === "text").map((b) => b.text).join("");
    return { data: JSON.parse(text) as T, usage: usageOf(res.usage), model: res.model };
  },
};

export type WebSource = { uri: string; title: string };

/**
 * One answer researched with Claude's web search tool (used by business discovery). Returns the
 * text, the web pages Claude's searches returned, token usage and the number of searches (billed
 * separately). Handles "pause_turn" (a long server-side search loop) by continuing the turn.
 */
export async function claudeWebSearch(prompt: string, opts: { system?: string; maxSearches?: number; signal?: AbortSignal } = {}) {
  const model = claudeSearchModel();
  const messages: Msg[] = [{ role: "user", content: prompt }];
  const usage: Usage = { inputTokens: 0, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0 };
  const sources = new Map<string, string>();
  let searches = 0;
  let text = "";
  for (let i = 0; i < 4; i++) {
    const res = await withBackoff("Claude", () => sdk().messages.create({
      model,
      max_tokens: 8000,
      system: opts.system,
      output_config: { effort: "low" },
      tools: [{ type: "web_search_20260318", name: "web_search", max_uses: opts.maxSearches ?? 5, user_location: { type: "approximate", country: "IN" } }],
      messages,
    }, { signal: opts.signal }), { signal: opts.signal, attempts: 1 });
    const u = usageOf(res.usage);
    usage.inputTokens += u.inputTokens; usage.outputTokens += u.outputTokens; usage.cacheReadTokens += u.cacheReadTokens; usage.cacheWriteTokens += u.cacheWriteTokens;
    searches += res.usage.server_tool_use?.web_search_requests ?? 0;
    for (const b of res.content) {
      if (b.type === "web_search_tool_result" && Array.isArray(b.content)) for (const r of b.content) sources.set(r.url, r.title);
    }
    text = res.content.filter((b): b is Anthropic.Messages.TextBlock => b.type === "text").map((b) => b.text).join("");
    if (res.stop_reason !== "pause_turn") break;
    messages.push({ role: "assistant", content: res.content as unknown as Block[] });
  }
  return { text, sources: [...sources].map(([uri, title]) => ({ uri, title })), usage, searches, model };
}
