import { env } from "./config";
import { get, getSetting, setSetting } from "./db";

/**
 * Runtime switches an owner can change from the app (stored in the settings table). Each falls
 * back to its environment default. Both default to the safe, zero-cost value.
 */

/** Is anything allowed to leave the server (email, WhatsApp)? Default: no. */
export const sendingEnabled = () => getSetting<boolean>("sending_enabled", env.sendingEnabled);
export const setSendingEnabled = (on: boolean) => setSetting("sending_enabled", Boolean(on));

/**
 * Test mode: emails go to OUTREACH_TEST_EMAIL and WhatsApp to OUTREACH_TEST_PHONE instead of the
 * business. An owner can switch it off in Settings to contact real businesses.
 */
export const testModeOn = () => getSetting<boolean>("test_mode", env.testMode);
export const setTestMode = (on: boolean) => setSetting("test_mode", Boolean(on));

/** Monthly Claude budget in USD. 0 = free template mode. */
export const aiBudgetUsd = async () => Math.max(0, Number(await getSetting<number>("ai_budget_usd", env.aiBudgetUsd)) || 0);
export const setAiBudgetUsd = (usd: number) => setSetting("ai_budget_usd", Math.max(0, Math.min(1000, Number(usd) || 0)));

export function monthStart(d = new Date()) {
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1)).toISOString();
}
/** Recorded Claude spend since the start of this month (UTC). */
export async function aiSpentThisMonth() {
  const r = await get<{ s: number | null }>("SELECT SUM(usd) s FROM cost_ledger WHERE unit IN ('tokens', 'web_search') AND created_at >= ?", monthStart());
  return Number(r?.s ?? 0);
}

// AI availability (provider configured + budget) lives in ./ai (aiStatus / aiReady).
