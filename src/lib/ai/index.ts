import { recordCost } from "../costs";
import { get } from "../db";
import { aiBudgetUsd, aiSpentThisMonth } from "../flags";
import { anthropicProvider } from "./anthropic";
import { geminiProvider } from "./gemini";
import { groqProvider } from "./groq";
import { AiBusyError, AiUnavailableError, type AiProvider, type StructuredRequest, type TurnEvents, type TurnRequest, type TurnResult, type Usage } from "./types";

export * from "./types";

/**
 * Provider registry and the rules every AI call goes through:
 *  - the primary provider is AI_PROVIDER, or the first configured of Gemini, Groq, Claude;
 *  - when the primary is rate-limited or overloaded, the call moves to the next configured
 *    provider (history is provider-neutral, so a task can continue mid-run);
 *  - free tiers cost $0 and are limited by a daily request cap (AI_DAILY_REQUEST_CAP);
 *    paid providers are limited by the owner's monthly $ budget;
 *  - every call's real token usage is recorded in the cost ledger.
 * A fake provider can be installed only by automated tests; it can never be selected in the app.
 */
const PROVIDERS: Record<string, AiProvider> = { gemini: geminiProvider, groq: groqProvider, anthropic: anthropicProvider };
const ORDER = ["gemini", "groq", "anthropic"];
let testProviders: AiProvider[] | null = null;

/** Tests only: install fake providers (first = primary, the rest = fallbacks). */
export function setTestProvider(p: AiProvider | AiProvider[] | null) {
  if (!process.env.VITEST) throw new Error("Test providers are only allowed in automated tests");
  testProviders = p == null ? null : Array.isArray(p) ? p : [p];
}

/** Primary first, then configured fallbacks. */
export function providerChain(): AiProvider[] {
  if (testProviders) return testProviders;
  const wanted = (process.env.AI_PROVIDER || "").toLowerCase();
  const ids = wanted && PROVIDERS[wanted] ? [wanted, ...ORDER.filter((x) => x !== wanted)] : ORDER;
  const configured = ids.map((id) => PROVIDERS[id]).filter((p) => p.configured());
  if (!configured.length) return [PROVIDERS[wanted] || geminiProvider];
  // Fallbacks are only the free (or explicitly chosen) providers: never silently move to a paid one.
  return [configured[0], ...configured.slice(1).filter((p) => p.free())];
}
export const provider = (): AiProvider => providerChain()[0];
export const providerById = (id: string) => (testProviders?.find((p) => p.id === id)) || PROVIDERS[id];

export const dailyRequestCap = () => Math.max(0, Number(process.env.AI_DAILY_REQUEST_CAP ?? 300) || 0);
const dayStart = () => new Date(new Date().toISOString().slice(0, 10)).toISOString();
export async function aiRequestsToday() {
  const r = await get<{ n: number }>("SELECT COUNT(*) n FROM cost_ledger WHERE unit = 'tokens' AND created_at >= ?", dayStart());
  return Number(r?.n ?? 0);
}

export type AiStatus = {
  /** "ready": real AI will run. Anything else: AI is off and the app says so. */
  state: "ready" | "not_configured" | "no_budget" | "budget_used";
  provider: string; providerLabel: string; model: string;
  configured: boolean; free: boolean; fallbacks: { id: string; label: string; model: string }[];
  budgetUsd: number; spentUsd: number; requestsToday: number; dailyCap: number;
  /** The chosen (paid) provider, when it is waiting for budget and a free one runs instead. */
  paused?: { id: string; label: string; reason: string };
  /** One plain sentence for the UI. */
  message: string;
};

export async function aiStatus(): Promise<AiStatus> {
  const chain = providerChain();
  const p = chain[0];
  const [budgetUsd, spentUsd, requestsToday] = await Promise.all([aiBudgetUsd(), aiSpentThisMonth(), aiRequestsToday()]);
  const dailyCap = dailyRequestCap();
  const fallbacks = chain.slice(1).map((x) => ({ id: x.id, label: x.label, model: x.model }));
  const base = { provider: p.id, providerLabel: p.label, model: p.model, configured: p.configured(), free: p.free(), fallbacks, budgetUsd, spentUsd, requestsToday, dailyCap };
  const fb = fallbacks.length ? ` Fallback: ${fallbacks.map((f) => f.label).join(", ")}.` : "";
  if (!p.configured()) return { ...base, state: "not_configured", message: `AI provider not configured. ${p.missing()}` };
  if (requestsToday >= dailyCap) return { ...base, state: "budget_used", message: `Today's AI request cap (${dailyCap}) is used up. AI is paused until tomorrow (UTC) or until AI_DAILY_REQUEST_CAP is raised.` };
  if (p.free()) return { ...base, state: "ready", message: `${p.label} (${p.model}) is on, free tier. ${requestsToday} of ${dailyCap} requests used today.${fb}` };
  // A paid primary without budget never runs; a free fallback (if any) runs instead, and the UI says so.
  const why = budgetUsd <= 0 ? "the monthly AI budget is $0" : spentUsd >= budgetUsd ? `this month's budget ($${budgetUsd}) is used up` : "";
  const free = why ? chain.slice(1).find((x) => x.configured() && x.free()) : undefined;
  if (why && free) {
    const rest = chain.slice(1).filter((x) => x !== free && x.free());
    return {
      ...base, provider: free.id, providerLabel: free.label, model: free.model, free: true, state: "ready",
      fallbacks: rest.map((x) => ({ id: x.id, label: x.label, model: x.model })),
      paused: { id: p.id, label: p.label, reason: why },
      message: `${p.label} is connected but paused: ${why}. Using ${free.label} (${free.model}, free tier) meanwhile; set a monthly budget in Settings to switch to ${p.label}.`,
    };
  }
  if (budgetUsd <= 0) return { ...base, state: "no_budget", message: `${p.label} is connected, but the monthly AI budget is $0, so no AI calls are made. The owner can set a budget in Settings.` };
  if (spentUsd >= budgetUsd) return { ...base, state: "budget_used", message: `This month's AI budget ($${budgetUsd}) is used up. AI is paused until next month or until the owner raises the budget.` };
  return { ...base, state: "ready", message: `${p.label} (${p.model}) is on. $${spentUsd.toFixed(2)} of $${budgetUsd} used this month.${fb}` };
}
export const aiReady = async () => (await aiStatus()).state === "ready";

async function guard() {
  const s = await aiStatus();
  if (s.state !== "ready") throw new AiUnavailableError(s.message);
}

export async function recordAiUsage(u: Usage, ref: string, p: AiProvider = provider(), model?: string) {
  await recordCost(p.id, "tokens", u.inputTokens + u.outputTokens + u.cacheReadTokens + u.cacheWriteTokens, p.costUsd(u, model), { estimated: false, ref });
}

/**
 * Providers out of their quota for a while (a daily free quota, or a long wait) are tried last
 * until the wait is over, so every step of a task doesn't hit the same wall and repeat the notice.
 */
const cooldown = new Map<string, number>();
function noteBusy(p: AiProvider, e: AiBusyError) {
  const long = e.retryAfterSec ? e.retryAfterSec > 60 : /quota|per day|daily/i.test(e.message);
  if (long) cooldown.set(p.id, Date.now() + Math.min(e.retryAfterSec || 30 * 60, 60 * 60) * 1000);
}
const cooling = (p: AiProvider) => (cooldown.get(p.id) ?? 0) > Date.now();
const ordered = (chain: AiProvider[]) => [...chain.filter((p) => !cooling(p)), ...chain.filter(cooling)];

/** Can this fallback take a call now? Paid fallbacks need budget left. */
async function usable(p: AiProvider) {
  if (!p.configured()) return false;
  if (p.free()) return true;
  const [b, s] = await Promise.all([aiBudgetUsd(), aiSpentThisMonth()]);
  return b > 0 && s < b;
}

/**
 * One agent turn: checks limits first, falls back to the next provider when one is busy (only
 * before any text was streamed, so nothing is shown twice), records the real usage after.
 */
export async function aiTurn(req: TurnRequest, ref: string, events?: TurnEvents): Promise<TurnResult> {
  await guard();
  const chain = ordered(providerChain());
  let streamed = false;
  const ev: TurnEvents = { ...events, onText: (d) => { streamed = true; events?.onText?.(d); } };
  let lastErr: unknown;
  for (let i = 0; i < chain.length; i++) {
    const p = chain[i];
    if (!(await usable(p))) continue; // paid providers run only with budget left
    try {
      const r = await p.turn(req, ev);
      await recordAiUsage(r.usage, ref, p, r.model);
      return {
        ...r, provider: p.id,
        message: { role: "assistant", text: r.text, toolCalls: r.toolCalls, ...(r.native !== undefined ? { native: { provider: p.id, data: r.native } } : {}) },
      };
    } catch (e) {
      lastErr = e;
      if (!(e instanceof AiBusyError) || streamed || req.signal?.aborted) throw e;
      noteBusy(p, e);
      const next = chain.slice(i + 1).find((x) => x.configured());
      if (next) events?.onNotice?.(`${e.message}. Switching to ${next.label}.`);
      console.warn("[ai]", e.message);
    }
  }
  throw lastErr instanceof AiBusyError ? new AiUnavailableError(`${lastErr.message}. No other AI provider is available right now; please try again in a minute.`) : lastErr ?? new AiUnavailableError("No AI provider can run right now (check keys and the budget in Settings).");
}

/** One structured (JSON) answer with the same limits and fallback rules. */
export async function aiStructured<T>(req: StructuredRequest, ref: string) {
  await guard();
  const chain = ordered(providerChain());
  let lastErr: unknown;
  for (let i = 0; i < chain.length; i++) {
    const p = chain[i];
    if (!(await usable(p))) continue; // paid providers run only with budget left
    try {
      const r = await p.structured<T>(req);
      await recordAiUsage(r.usage, ref, p, r.model);
      return { ...r, provider: p.id };
    } catch (e) {
      lastErr = e;
      if (!(e instanceof AiBusyError) || req.signal?.aborted) throw e;
      noteBusy(p, e);
      console.warn("[ai]", e.message);
    }
  }
  throw lastErr instanceof AiBusyError ? new AiUnavailableError(`${lastErr.message}. No other AI provider is available right now; please try again in a minute.`) : lastErr ?? new AiUnavailableError("No AI provider can run right now (check keys and the budget in Settings).");
}
