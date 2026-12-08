import { recordCost } from "../costs";
import { aiBudgetUsd, aiSpentThisMonth } from "../flags";
import { anthropicProvider } from "./anthropic";
import { AiUnavailableError, type AiProvider, type StructuredRequest, type TurnEvents, type TurnRequest, type Usage } from "./types";

export * from "./types";

/**
 * Provider registry. Add a provider by writing an adapter (see anthropic.ts) and listing it here.
 * A fake provider can be installed only by automated tests; it can never be selected in the app.
 */
const PROVIDERS: Record<string, AiProvider> = { anthropic: anthropicProvider };
let testProvider: AiProvider | null = null;

export function setTestProvider(p: AiProvider | null) {
  if (!process.env.VITEST) throw new Error("Test providers are only allowed in automated tests");
  testProvider = p;
}

export function provider(): AiProvider {
  if (testProvider) return testProvider;
  return PROVIDERS[(process.env.AI_PROVIDER || "anthropic").toLowerCase()] || anthropicProvider;
}

export type AiStatus = {
  /** "ready": real AI will run. Anything else: AI is off and the app says so. */
  state: "ready" | "not_configured" | "no_budget" | "budget_used";
  provider: string; providerLabel: string; model: string;
  configured: boolean; budgetUsd: number; spentUsd: number;
  /** One plain sentence for the UI. */
  message: string;
};

export async function aiStatus(): Promise<AiStatus> {
  const p = provider();
  const [budgetUsd, spentUsd] = await Promise.all([aiBudgetUsd(), aiSpentThisMonth()]);
  const base = { provider: p.id, providerLabel: p.label, model: p.model, configured: p.configured(), budgetUsd, spentUsd };
  if (!p.configured()) return { ...base, state: "not_configured", message: `AI provider not configured. ${p.missing()}` };
  if (budgetUsd <= 0) return { ...base, state: "no_budget", message: `${p.label} is connected, but the monthly AI budget is $0, so no AI calls are made. The owner can set a budget in Settings.` };
  if (spentUsd >= budgetUsd) return { ...base, state: "budget_used", message: `This month's AI budget ($${budgetUsd}) is used up. AI is paused until next month or until the owner raises the budget.` };
  return { ...base, state: "ready", message: `${p.label} (${p.model}) is on. $${spentUsd.toFixed(2)} of $${budgetUsd} used this month.` };
}
export const aiReady = async () => (await aiStatus()).state === "ready";

async function guard() {
  const s = await aiStatus();
  if (s.state !== "ready") throw new AiUnavailableError(s.message);
}

export async function recordAiUsage(u: Usage, ref: string) {
  const p = provider();
  await recordCost(p.id, "tokens", u.inputTokens + u.outputTokens + u.cacheReadTokens + u.cacheWriteTokens, p.costUsd(u), { estimated: false, ref });
}

/** One agent turn: checks the budget first, records the real usage after. */
export async function aiTurn(req: TurnRequest, ref: string, events?: TurnEvents) {
  await guard();
  const r = await provider().turn(req, events);
  await recordAiUsage(r.usage, ref);
  return r;
}

/** One structured (JSON schema) answer: checks the budget first, records the real usage after. */
export async function aiStructured<T>(req: StructuredRequest, ref: string) {
  await guard();
  const r = await provider().structured<T>(req);
  await recordAiUsage(r.usage, ref);
  return r;
}
