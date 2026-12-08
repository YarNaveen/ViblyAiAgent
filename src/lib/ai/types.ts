/**
 * Provider-independent AI interface. The agent runtime, research and message writing talk only to
 * this interface, so providers can be swapped, and a run can move from one provider to another
 * mid-task (e.g. Gemini is rate-limited, so the next step runs on Groq).
 *
 * Conversation history is kept in one neutral format (`ChatItem[]`) and stored as JSON. Each
 * adapter converts it to its own wire format. Data a provider must get back unchanged (Gemini
 * thought signatures, Claude thinking blocks) rides along in `native`, tagged with the provider
 * that produced it; other providers ignore it.
 */
export type ToolSpec = { name: string; description: string; jsonSchema: Record<string, unknown> };
export type ToolCall = { id: string; name: string; input: unknown };
export type ToolResult = { id: string; name: string; content: string; isError?: boolean };
export type Usage = { inputTokens: number; outputTokens: number; cacheReadTokens: number; cacheWriteTokens: number };
export type StopReason = "end" | "tool_use" | "max_tokens" | "refusal" | "other";

export type ChatItem =
  | { role: "user"; text: string }
  | { role: "assistant"; text: string; toolCalls: ToolCall[]; native?: { provider: string; data: unknown } }
  | { role: "tool"; results: ToolResult[] };
/** @deprecated kept for older imports; history is `ChatItem[]`. */
export type NativeMessage = ChatItem;

export const userItem = (text: string): ChatItem => ({ role: "user", text });
export const assistantItem = (text: string): ChatItem => ({ role: "assistant", text, toolCalls: [] });
export const toolItem = (results: ToolResult[]): ChatItem => ({ role: "tool", results });

/** Reads stored history, including runs saved before the neutral format existed. */
export function normalizeHistory(raw: unknown): ChatItem[] {
  if (!Array.isArray(raw)) return [];
  const out: ChatItem[] = [];
  for (const m of raw as Record<string, unknown>[]) {
    if (!m || typeof m !== "object") continue;
    if (m.role === "user" && typeof m.text === "string") out.push({ role: "user", text: m.text });
    else if (m.role === "assistant" && typeof m.text === "string") out.push({ role: "assistant", text: m.text, toolCalls: Array.isArray(m.toolCalls) ? (m.toolCalls as ToolCall[]) : [], ...(m.native ? { native: m.native as { provider: string; data: unknown } } : {}) });
    else if (m.role === "tool" && Array.isArray(m.results)) out.push({ role: "tool", results: m.results as ToolResult[] });
    // Old format: { role, content: string }. Older tool blocks can't be replayed safely and are dropped.
    else if ((m.role === "user" || m.role === "assistant") && typeof m.content === "string") out.push(m.role === "user" ? userItem(m.content) : assistantItem(m.content));
  }
  return out;
}

export type TurnEvents = {
  /** A piece of the visible answer, as it is generated. */
  onText?: (delta: string) => void;
  /** A plain-words note about what happened (e.g. "Gemini is rate-limited, using Groq"). */
  onNotice?: (message: string) => void;
};

export type TurnRequest = {
  system: string;
  messages: ChatItem[];
  tools: ToolSpec[];
  maxTokens?: number;
  effort?: "low" | "medium" | "high";
  signal?: AbortSignal;
};
/** What an adapter returns for one turn. */
export type ProviderTurn = {
  text: string;
  toolCalls: ToolCall[];
  /** Provider data to send back unchanged on later turns. */
  native?: unknown;
  stopReason: StopReason;
  usage: Usage;
  model: string;
};
export type TurnResult = ProviderTurn & {
  /** The assistant turn, to append to the history as returned. */
  message: ChatItem;
  /** Which provider answered (after any fallback). */
  provider: string;
};

export type StructuredRequest = {
  system: string;
  messages: { role: "user" | "assistant"; content: string }[];
  schema: Record<string, unknown>;
  effort?: "low" | "medium" | "high";
  maxTokens?: number;
  /** "fast": classification and research on a small, cheap model when the provider has one. */
  tier?: "main" | "fast";
  signal?: AbortSignal;
};

export interface AiProvider {
  /** Stable id stored with runs and costs, e.g. "gemini". */
  id: string;
  label: string;
  model: string;
  /** Free tier: calls cost $0 and are limited by a daily request cap instead of the $ budget. */
  free(): boolean;
  /** True when credentials exist on the server. Never returns or logs the credential itself. */
  configured(): boolean;
  /** What is missing, in plain words, when not configured. */
  missing(): string;
  /** USD for a usage record at list price (0 on a free tier). */
  costUsd(u: Usage, model?: string): number;
  /** One model turn, streaming visible text through `events.onText`. */
  turn(req: TurnRequest, events?: TurnEvents): Promise<ProviderTurn>;
  /** One JSON answer that matches the schema (research reports, drafts, decisions). */
  structured<T>(req: StructuredRequest): Promise<{ data: T; usage: Usage; model: string }>;
}

/** Thrown when an AI feature is used without a configured provider or budget. */
export class AiUnavailableError extends Error {}

/** The provider is rate-limited or overloaded right now; another provider may take the call. */
export class AiBusyError extends Error {
  constructor(public provider: string, message: string, public retryAfterSec = 0) {
    super(message);
  }
}

export const emptyUsage = (): Usage => ({ inputTokens: 0, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0 });

/** Parses model JSON output, tolerating a ```json fence. */
export function parseJsonText<T>(text: string): T {
  const t = text.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  try {
    return JSON.parse(t) as T;
  } catch {
    const s = t.indexOf("{"), e = t.lastIndexOf("}");
    if (s >= 0 && e > s) return JSON.parse(t.slice(s, e + 1)) as T;
    throw new Error("The AI returned an answer that isn't valid JSON");
  }
}

/** JSON Schema without keys some providers reject. */
export function cleanSchema(s: Record<string, unknown>): Record<string, unknown> {
  const { $schema: _drop, ...rest } = s;
  void _drop;
  return rest;
}
