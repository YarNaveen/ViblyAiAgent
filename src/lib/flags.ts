import { env } from "./config";
import { get, getSetting, setSetting } from "./db";

/**
 * Runtime switches an owner can change from the app (stored in the settings table). Each falls
 * back to its environment default. Both default to the safe, zero-cost value.
 */

/** Is anything allowed to leave the server (email, WhatsApp)? Default: no. */
export const sendingEnabled = () => getSetting<boolean>("sending_enabled", env.sendingEnabled);
export const setSendingEnabled = (on: boolean) => setSetting("sending_enabled", Boolean(on));

/** Monthly Claude budget in USD. 0 = free template mode. */
export const aiBudgetUsd = async () => Math.max(0, Number(await getSetting<number>("ai_budget_usd", env.aiBudgetUsd)) || 0);
export const setAiBudgetUsd = (usd: number) => setSetting("ai_budget_usd", Math.max(0, Math.min(1000, Number(usd) || 0)));

export function monthStart(d = new Date()) {
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1)).toISOString();
}
/** Recorded Claude spend since the start of this month (UTC). */
export async function aiSpentThisMonth() {
  const r = await get<{ s: number | null }>("SELECT SUM(usd) s FROM cost_ledger WHERE provider = 'anthropic' AND created_at >= ?", monthStart());
  return Number(r?.s ?? 0);
}

export type AiMode = { mode: "claude" | "template"; reason: string; budget: number; spent: number; hasKey: boolean };
/**
 * Claude is used only when a key is configured AND the monthly budget is above $0 AND not used
 * up. Otherwise every AI feature runs in free template mode.
 */
export async function aiMode(): Promise<AiMode> {
  const [budget, spent] = await Promise.all([aiBudgetUsd(), aiSpentThisMonth()]);
  const hasKey = env.hasAnthropic;
  if (!hasKey) return { mode: "template", reason: "No Claude API key set", budget, spent, hasKey };
  if (budget <= 0) return { mode: "template", reason: "AI budget is $0 (free mode)", budget, spent, hasKey };
  if (spent >= budget) return { mode: "template", reason: `This month's AI budget ($${budget}) is used up`, budget, spent, hasKey };
  return { mode: "claude", reason: "Claude online", budget, spent, hasKey };
}
export const aiEnabled = async () => (await aiMode()).mode === "claude";
