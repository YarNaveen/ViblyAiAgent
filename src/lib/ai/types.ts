/**
 * Provider-independent AI interface. The agent runtime, research and message writing talk only to
 * this interface, so another provider (e.g. Cohere) can be added as one new adapter file.
 *
 * A conversation's message history is kept in the provider's own format (`NativeMessage[]`) and
 * stored as JSON, because providers attach data to turns (e.g. Claude's thinking blocks) that must
 * be sent back unchanged. The runtime never looks inside it.
 */
export type NativeMessage = unknown;

export type ToolSpec = { name: string; description: string; jsonSchema: Record<string, unknown> };
export type ToolCall = { id: string; name: string; input: unknown };
export type ToolResult = { id: string; content: string; isError?: boolean };
export type Usage = { inputTokens: number; outputTokens: number; cacheReadTokens: number; cacheWriteTokens: number };
export type StopReason = "end" | "tool_use" | "max_tokens" | "refusal" | "other";

export type TurnEvents = {
  /** A piece of the visible answer, as it is generated. */
  onText?: (delta: string) => void;
};

export type TurnRequest = {
  system: string;
  messages: NativeMessage[];
  tools: ToolSpec[];
  maxTokens?: number;
  effort?: "low" | "medium" | "high";
  signal?: AbortSignal;
};
export type TurnResult = {
  /** The assistant turn in native format, to append to the history exactly as returned. */
  message: NativeMessage;
  text: string;
  toolCalls: ToolCall[];
  stopReason: StopReason;
  usage: Usage;
  model: string;
};

export type StructuredRequest = {
  system: string;
  messages: { role: "user" | "assistant"; content: string }[];
  schema: Record<string, unknown>;
  effort?: "low" | "medium" | "high";
  maxTokens?: number;
};

export interface AiProvider {
  /** Stable id stored with runs and costs, e.g. "anthropic". */
  id: string;
  label: string;
  model: string;
  /** True when credentials exist on the server. Never returns or logs the credential itself. */
  configured(): boolean;
  /** What is missing, in plain words, when not configured. */
  missing(): string;
  /** USD for a usage record at list price. */
  costUsd(u: Usage): number;
  userMessage(text: string): NativeMessage;
  assistantText(text: string): NativeMessage;
  toolResults(results: ToolResult[]): NativeMessage;
  /** One model turn, streaming visible text through `events.onText`. */
  turn(req: TurnRequest, events?: TurnEvents): Promise<TurnResult>;
  /** One JSON-schema-constrained answer (research reports, drafts, decisions). */
  structured<T>(req: StructuredRequest): Promise<{ data: T; usage: Usage; model: string }>;
}

/** Thrown when an AI feature is used without a configured provider or budget. */
export class AiUnavailableError extends Error {}
