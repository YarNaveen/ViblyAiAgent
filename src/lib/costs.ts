import { all, insert, now, uid } from "./db";
import { monthStart } from "./flags";

/**
 * Cost ledger: every call to an external service is recorded here with its unit and price, so
 * spending is visible and budgets can be enforced. Free calls are recorded with usd = 0.
 */
/** External service ids; AI providers record under their own id (e.g. "anthropic"). */
export type Provider = string;

export async function recordCost(provider: Provider, unit: string, quantity: number, usd: number, opts: { estimated?: boolean; ref?: string } = {}) {
  await insert("cost_ledger", { id: uid("cl_"), provider, unit, quantity, usd, estimated: opts.estimated ?? false, ref: opts.ref ?? null, created_at: now() });
}

export async function costSummary() {
  const rows = await all<{ provider: string; unit: string; q: number; usd: number; calls: number }>(
    "SELECT provider, unit, SUM(quantity) q, SUM(usd) usd, COUNT(*) calls FROM cost_ledger WHERE created_at >= ? GROUP BY provider, unit ORDER BY provider",
    monthStart(),
  );
  const total = rows.reduce((a, r) => a + Number(r.usd || 0), 0);
  return { since: monthStart(), totalUsd: Math.round(total * 10000) / 10000, rows: rows.map((r) => ({ ...r, q: Number(r.q), usd: Number(r.usd), calls: Number(r.calls) })) };
}
