import { AiBusyError } from "./types";

/**
 * Retry with backoff for free-tier rate limits and brief overloads. Short waits are retried here;
 * long waits (a per-minute quota with 40s left, or a daily quota) are not waited out: an
 * `AiBusyError` is thrown so the caller can switch to the fallback provider instead.
 */
const BUSY = new Set([429, 503, 529]);
const TRANSIENT = new Set([408, 500, 502, 504]);

export function errStatus(e: unknown): number {
  const x = e as { status?: unknown; code?: unknown };
  const n = Number(x?.status ?? x?.code);
  // Only HTTP statuses: a DOMException AbortError has code 20, which is not one.
  return Number.isFinite(n) && n >= 100 && n < 600 ? n : 0;
}

/** Seconds the provider asked us to wait, if it said (Gemini: "retryDelay": "21s"; others: "try again in 2.5s"). */
export function retryDelaySec(e: unknown): number {
  const msg = e instanceof Error ? e.message : String(e ?? "");
  const m = msg.match(/retryDelay"?\s*:\s*"?(\d+(?:\.\d+)?)s/i) || msg.match(/try again in (\d+(?:\.\d+)?)\s*s/i);
  const h = (e as { headers?: Record<string, string> | Headers })?.headers;
  const ra = h ? (typeof (h as Headers).get === "function" ? (h as Headers).get("retry-after") : (h as Record<string, string>)["retry-after"]) : null;
  return m ? Number(m[1]) : ra && !Number.isNaN(Number(ra)) ? Number(ra) : 0;
}

/** The provider's own short explanation, without JSON noise. */
function reason(e: unknown) {
  const raw = e instanceof Error ? e.message : String(e ?? "");
  // Google nests the JSON error inside a string, so quotes may be escaped once or twice.
  const flat = raw.replace(/\\+n/g, " ").replace(/\\+"/g, '"');
  const all = [...flat.matchAll(/"message"\s*:\s*"([^"]*)"/g)].map((x) => x[1]).filter((x) => x && !x.trim().startsWith("{"));
  const m = all.length ? [all[0], all[all.length - 1]] : null;
  return (m ? m[1] : "").replace(/ For more information.*$/i, "").replace(/\s+/g, " ").trim().slice(0, 160);
}

const dailyQuota = (e: unknown) => /per ?day|PerDay|daily/i.test(e instanceof Error ? e.message : String(e ?? ""));

function sleep(ms: number, signal?: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    if (signal?.aborted) return reject(signal.reason ?? new Error("aborted"));
    const t = setTimeout(resolve, ms);
    signal?.addEventListener("abort", () => { clearTimeout(t); reject(signal.reason ?? new Error("aborted")); }, { once: true });
  });
}

export async function withBackoff<T>(provider: string, fn: () => Promise<T>, opts: { signal?: AbortSignal; attempts?: number; maxWaitSec?: number } = {}): Promise<T> {
  const attempts = opts.attempts ?? 3;
  const maxWait = opts.maxWaitSec ?? 8;
  for (let i = 1; ; i++) {
    try {
      return await fn();
    } catch (e) {
      if (opts.signal?.aborted) throw e;
      const status = errStatus(e);
      // The provider didn't answer in time (our own cancel was ruled out above): treat it as busy
      // and hand over to the fallback at once rather than waiting through another timeout.
      if (!status && /abort|timed? ?out|ETIMEDOUT|ECONNRESET|fetch failed|socket hang up/i.test(`${(e as Error)?.name} ${(e as Error)?.message}`)) {
        throw new AiBusyError(provider, `${provider} did not answer in time (it may be overloaded)`);
      }
      if (!BUSY.has(status) && !TRANSIENT.has(status)) throw e;
      const asked = retryDelaySec(e);
      const wait = asked || Math.min(maxWait, 2 ** (i - 1)) + Math.random() * 0.5;
      const label = status === 429 ? (dailyQuota(e) ? "has used today's free quota" : "is rate-limited") : "is busy";
      if (i >= attempts || wait > maxWait || (status === 429 && dailyQuota(e))) {
        const why = reason(e);
        if (BUSY.has(status) || TRANSIENT.has(status)) throw new AiBusyError(provider, `${provider} ${label} (HTTP ${status}${why ? `: ${why}` : ""})${asked ? `, retry after ${Math.ceil(asked)}s` : ""}`, asked);
        throw e;
      }
      await sleep(wait * 1000, opts.signal);
    }
  }
}
