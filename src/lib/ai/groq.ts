import Groq from "groq-sdk";
import { MODEL_PRICES } from "../config";
import { withBackoff } from "./retry";
import { envModels, tryModels } from "./fallback";
import { AiBusyError, cleanSchema, emptyUsage, parseJsonText, type AiProvider, type ChatItem, type ProviderTurn, type StopReason, type StructuredRequest, type ToolCall, type TurnEvents, type TurnRequest, type Usage } from "./types";

/**
 * Groq (OpenAI-compatible chat API) via the official groq-sdk. Used as the automatic fallback
 * when Gemini is rate-limited, and for speech-to-text (Whisper). Key: GROQ_API_KEY, server only.
 *
 *  - GROQ_MODEL: default openai/gpt-oss-120b (supports tools and JSON output). Set it to any
 *    model your Groq account lists, e.g. llama-3.3-70b-versatile where available.
 *  - GROQ_FAST_MODEL: default openai/gpt-oss-20b.
 */
type Msg = Groq.Chat.Completions.ChatCompletionMessageParam;
const key = () => process.env.GROQ_API_KEY?.trim() || "";
export const groqModel = () => process.env.GROQ_MODEL?.trim() || "openai/gpt-oss-120b";
export const groqFastModel = () => process.env.GROQ_FAST_MODEL?.trim() || "openai/gpt-oss-20b";
export const groqWhisperModel = () => process.env.GROQ_STT_MODEL?.trim() || "whisper-large-v3-turbo";

let client: Groq | null = null;
let clientKey = "";
export function groqSdk() {
  const k = key();
  if (!client || clientKey !== k) {
    client = new Groq({ apiKey: k, maxRetries: 0, timeout: 90_000 });
    clientKey = k;
  }
  return client;
}
/** Test hook: replace the SDK client with a fake. */
export function setGroqClient(c: unknown) {
  client = c as Groq | null;
  clientKey = key();
}

/** Neutral history -> OpenAI-style messages. */
export function toGroqMessages(system: string, items: ChatItem[]): Msg[] {
  const out: Msg[] = [{ role: "system", content: system }];
  for (const m of items) {
    if (m.role === "user") out.push({ role: "user", content: m.text });
    else if (m.role === "assistant") {
      out.push({
        role: "assistant",
        content: m.text || (m.toolCalls.length ? null : "(no reply)"),
        ...(m.toolCalls.length ? { tool_calls: m.toolCalls.map((c) => ({ id: c.id, type: "function" as const, function: { name: c.name, arguments: JSON.stringify(c.input ?? {}) } })) } : {}),
      });
    } else for (const r of m.results) out.push({ role: "tool", tool_call_id: r.id, content: r.isError ? `ERROR: ${r.content}` : r.content });
  }
  return out;
}

function usageOf(u: { prompt_tokens?: number; completion_tokens?: number } | null | undefined): Usage {
  return u ? { inputTokens: u.prompt_tokens ?? 0, outputTokens: u.completion_tokens ?? 0, cacheReadTokens: 0, cacheWriteTokens: 0 } : emptyUsage();
}
const reasoning = (model: string, effort?: string) =>
  /gpt-oss/.test(model) ? { reasoning_effort: (effort || "medium") as "low" | "medium" | "high" }
  : /qwen/.test(model) ? { reasoning_format: "hidden" as const } : {};

/**
 * Each Groq model has its own free limits (gpt-oss-120b: 8K tokens a minute), so a busy or
 * exhausted model hands over to the next one.
 */
const groqChat = () => [groqModel(), ...envModels("GROQ_FALLBACK_MODELS", ["openai/gpt-oss-20b", "qwen/qwen3.8-27b"])];
const groqFast = () => [groqFastModel(), ...envModels("GROQ_FALLBACK_MODELS", ["openai/gpt-oss-20b", "qwen/qwen3.8-27b"]), groqModel()];
/** Groq counts the requested output size against the per-minute limit, so ask for no more than needed. */
const CHAT_MAX_TOKENS = Number(process.env.GROQ_MAX_TOKENS) || 2048;

export const groqProvider: AiProvider = {
  id: "groq",
  label: "Groq",
  get model() { return groqModel(); },
  free: () => (process.env.GROQ_TIER || "free").toLowerCase() !== "paid",
  configured: () => Boolean(key()),
  missing: () => "GROQ_API_KEY is not set on the server. Create a free key at console.groq.com/keys and put it in .env.local.",
  costUsd(u, model) {
    if (groqProvider.free()) return 0;
    const p = MODEL_PRICES[model || groqModel()] || MODEL_PRICES["openai/gpt-oss-120b"];
    return (u.inputTokens * p.input + u.outputTokens * p.output) / 1_000_000;
  },

  turn(req: TurnRequest, events?: TurnEvents): Promise<ProviderTurn> {
    return tryModels(groqChat(), (model) => groqTurn(model, req, events), req.signal);
  },

  structured<T>(req: StructuredRequest) {
    return tryModels(req.tier === "fast" ? groqFast() : groqChat(), (model) => groqStructured<T>(model, req), req.signal);
  },
};

async function groqTurn(model: string, req: TurnRequest, events?: TurnEvents): Promise<ProviderTurn> {
  {
    const stream = await withBackoff("Groq", () => groqSdk().chat.completions.create({
      model,
      messages: toGroqMessages(req.system, req.messages),
      ...(req.tools.length ? { tools: req.tools.map((t) => ({ type: "function" as const, function: { name: t.name, description: t.description, parameters: cleanSchema(t.jsonSchema) } })), tool_choice: "auto" as const } : {}),
      max_completion_tokens: Math.min(req.maxTokens ?? CHAT_MAX_TOKENS, 8192),
      ...reasoning(model, req.effort),
      stream: true,
    }, { signal: req.signal }), { signal: req.signal, maxWaitSec: 20 });

    let text = "";
    let finish = "";
    let usage = emptyUsage();
    const calls = new Map<number, { id: string; name: string; args: string }>();
    for await (const chunk of stream) {
      const c = chunk.choices?.[0];
      const d = c?.delta;
      if (d?.content) { text += d.content; events?.onText?.(d.content); }
      for (const tc of d?.tool_calls ?? []) {
        const cur = calls.get(tc.index) ?? { id: "", name: "", args: "" };
        if (tc.id) cur.id = tc.id;
        if (tc.function?.name) cur.name += tc.function.name;
        if (tc.function?.arguments) cur.args += tc.function.arguments;
        calls.set(tc.index, cur);
      }
      if (c?.finish_reason) finish = c.finish_reason;
      const u = chunk.x_groq?.usage ?? (chunk as { usage?: { prompt_tokens?: number; completion_tokens?: number } }).usage;
      if (u) usage = usageOf(u);
    }
    const toolCalls: ToolCall[] = [...calls.entries()].sort((a, b) => a[0] - b[0]).map(([i, c]) => {
      let input: unknown = {};
      try { input = c.args ? JSON.parse(c.args) : {}; } catch { input = { __invalid_json: c.args.slice(0, 500) }; }
      return { id: c.id || `gq_${Date.now().toString(36)}_${i}`, name: c.name, input };
    });
    const stopReason: StopReason = toolCalls.length ? "tool_use" : finish === "length" ? "max_tokens" : finish === "content_filter" ? "refusal" : "end";
    return { text: text.trim(), toolCalls, stopReason, usage, model };
  }
}

async function groqStructured<T>(model: string, req: StructuredRequest) {
  {
    const res = await withBackoff("Groq", () => groqSdk().chat.completions.create({
      model,
      messages: [{ role: "system", content: req.system }, ...req.messages.map((m) => ({ role: m.role, content: m.content }) as Msg)],
      response_format: { type: "json_schema", json_schema: { name: "answer", schema: cleanSchema(req.schema) } },
      max_completion_tokens: req.maxTokens ?? 8192,
      ...reasoning(model, req.tier === "fast" ? "low" : req.effort),
    }, { signal: req.signal }), { signal: req.signal, maxWaitSec: 20 });
    const c = res.choices[0];
    if (c?.finish_reason === "length") throw new Error("The AI response was too long. Please try a shorter request.");
    return { data: parseJsonText<T>(c?.message?.content ?? ""), usage: usageOf(res.usage), model };
  }
}

/** Speech to text with Groq Whisper. `audio` is the recorded clip; nothing is stored. */
export async function groqTranscribe(audio: File, opts: { language?: string; signal?: AbortSignal } = {}) {
  const res = await withBackoff("Groq", () => groqSdk().audio.transcriptions.create({
    file: audio, model: groqWhisperModel(), response_format: "json", temperature: 0, ...(opts.language ? { language: opts.language } : {}),
  }, { signal: opts.signal }), { signal: opts.signal, attempts: 2 });
  return { text: (res.text || "").trim(), model: groqWhisperModel() };
}

/** Model for free web search (Groq's built-in browser_search tool). */
export const groqSearchModel = () => process.env.GROQ_SEARCH_MODEL?.trim() || "openai/gpt-oss-120b";

type ExecutedTool = { type?: string; arguments?: string; output?: string };

/**
 * One answer researched with Groq's built-in web search (browser_search, free on the Groq free
 * tier within its rate limits). Returns the text, the web pages the searches returned, and usage.
 */
export async function groqWebSearch(prompt: string, opts: { system?: string; signal?: AbortSignal } = {}) {
  // Each Groq model has its own free daily allowance: when the main search model's is used up,
  // the smaller model searches instead.
  const models = [...new Set([groqSearchModel(), groqFastModel()])];
  for (let i = 0; ; i++) {
    try {
      return await groqWebSearchWith(models[i], prompt, opts);
    } catch (e) {
      const busy = e instanceof AiBusyError;
      if (!busy || i >= models.length - 1 || opts.signal?.aborted) throw e;
      console.warn("[groq] web search model busy, trying", models[i + 1]);
    }
  }
}

async function groqWebSearchWith(model: string, prompt: string, opts: { system?: string; signal?: AbortSignal }) {
  const res = await withBackoff("Groq", () => groqSdk().chat.completions.create({
    model,
    messages: [...(opts.system ? [{ role: "system", content: opts.system } as Msg] : []), { role: "user", content: prompt }],
    tools: [{ type: "browser_search" }] as unknown as Groq.Chat.Completions.ChatCompletionTool[],
    tool_choice: "required",
    max_completion_tokens: 8192,
    ...reasoning(model, "low"),
  }, { signal: opts.signal }), { signal: opts.signal, attempts: 2 });
  const msg = res.choices[0]?.message as (Groq.Chat.Completions.ChatCompletionMessage & { executed_tools?: ExecutedTool[] }) | undefined;
  const executed = (msg?.executed_tools || []).filter((t) => t.type === "browser_search");
  const sources = new Set<string>();
  for (const t of executed) {
    for (const u of String(t.output || "").match(/https?:\/\/[^\s"'<>【】\]\)]+/g) || []) {
      if (!/(^https?:\/\/)?([a-z0-9-]+\.)*exa\.ai\//i.test(u)) sources.add(u.replace(/[.,;]+$/, ""));
    }
  }
  // The raw search results, so callers can keep only contact details that really appear in them.
  const raw = (msg?.executed_tools || []).map((t) => String(t.output || "")).join("\n");
  return { text: msg?.content || "", sources: [...sources].map((uri) => ({ uri, title: "" })), raw, usage: usageOf(res.usage), searches: executed.length, model };
}
