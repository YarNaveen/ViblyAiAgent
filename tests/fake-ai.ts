import type { AiProvider, TurnRequest, TurnResult } from "@/lib/ai";

/**
 * A scripted fake AI provider: lets tests drive the real runtime without any network call or
 * cost. It can only be installed under Vitest (setTestProvider refuses otherwise).
 */
export type Step = { text?: string; calls?: { name: string; input: unknown }[]; stop?: TurnResult["stopReason"]; throws?: Error; waitForAbort?: boolean; textThenThrow?: Error };

export function makeFake(id = "fake", opts: { free?: boolean } = {}) {
  const script: Step[] = [];
  const seen: TurnRequest[] = [];
  let n = 0;
  const provider: AiProvider = {
    id, label: `Fake ${id} (tests only)`, model: `${id}-1`,
    free: () => Boolean(opts.free),
    configured: () => true, missing: () => "",
    costUsd: (u) => (opts.free ? 0 : (u.inputTokens + u.outputTokens) / 1_000_000),
    async turn(req, events) {
      seen.push(JSON.parse(JSON.stringify({ ...req, signal: undefined })));
      const s = script.shift();
      if (!s) throw new Error(`no scripted step for ${id}`);
      if (s.waitForAbort) await new Promise((_, rej) => req.signal?.addEventListener("abort", () => rej(new Error("aborted"))));
      if (s.throws) throw s.throws;
      if (s.text) for (const w of s.text.split(" ")) events?.onText?.(w + " ");
      if (s.textThenThrow) throw s.textThenThrow;
      const calls = (s.calls || []).map((c) => ({ id: `${id}_tu_${++n}`, ...c }));
      return { text: s.text || "", toolCalls: calls, native: { from: id }, stopReason: s.stop || (calls.length ? "tool_use" : "end"), usage: { inputTokens: 100, outputTokens: 20, cacheReadTokens: 0, cacheWriteTokens: 0 }, model: `${id}-1` };
    },
    async structured<T>() {
      const s = script.shift();
      if (s?.throws) throw s.throws;
      return { data: JSON.parse(s?.text || "{}") as T, usage: { inputTokens: 10, outputTokens: 5, cacheReadTokens: 0, cacheWriteTokens: 0 }, model: `${id}-1` };
    },
  };
  return { provider, script, seen };
}
