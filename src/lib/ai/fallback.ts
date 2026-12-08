import { AiBusyError } from "./types";

/**
 * Free tiers limit each model separately, so when one model is out of quota (or busy) the same
 * provider usually still has another that answers. Models that ran out of their daily quota are
 * skipped for up to an hour so later turns stay on one working model.
 */
const cooling = new Map<string, number>();

const isCooling = (m: string) => (cooling.get(m) || 0) > Date.now();

function note(model: string, e: AiBusyError) {
  const long = e.retryAfterSec ? e.retryAfterSec > 60 : /quota|per day|daily/i.test(e.message);
  if (long) cooling.set(model, Date.now() + Math.min(e.retryAfterSec || 30 * 60, 60 * 60) * 1000);
}

/** The listed models without duplicates or blanks, ready ones first. */
export function modelOrder(models: string[]) {
  const list = [...new Set(models.map((m) => m.trim()).filter(Boolean))];
  return [...list.filter((m) => !isCooling(m)), ...list.filter(isCooling)];
}

/** Comma-separated model list from an env var, or the defaults. */
export const envModels = (name: string, defaults: string[]) => (process.env[name]?.split(",") ?? defaults);

/** Run `fn` with each model in turn until one is not busy. Other errors stop at once. */
export async function tryModels<T>(models: string[], fn: (model: string) => Promise<T>, signal?: AbortSignal): Promise<T> {
  let last: unknown;
  for (const m of modelOrder(models)) {
    if (signal?.aborted) break;
    try {
      return await fn(m);
    } catch (e) {
      if (!(e instanceof AiBusyError)) throw e;
      note(m, e);
      last = e;
    }
  }
  throw last ?? new Error("Cancelled");
}

/** For tests. */
export const resetModelCooldown = () => cooling.clear();
