import { get, now, run } from "./db";

/**
 * Fixed-window rate limiter stored in the database, so it works across restarts and on any
 * host. `hit` returns false once `limit` hits happened in the current window.
 */
export async function hit(bucket: string, limit: number, windowSeconds: number): Promise<boolean> {
  const t = now();
  const row = await get<{ count: number; reset_at: string }>("SELECT count, reset_at FROM rate_limits WHERE bucket = ?", bucket);
  if (!row || row.reset_at <= t) {
    const reset = new Date(Date.now() + windowSeconds * 1000).toISOString();
    await run("INSERT INTO rate_limits (bucket, count, reset_at) VALUES (?, 1, ?) ON CONFLICT (bucket) DO UPDATE SET count = 1, reset_at = excluded.reset_at", bucket, reset);
    return true;
  }
  if (Number(row.count) >= limit) return false;
  await run("UPDATE rate_limits SET count = count + 1 WHERE bucket = ?", bucket);
  return true;
}
export const clearLimit = (bucket: string) => run("DELETE FROM rate_limits WHERE bucket = ?", bucket);

/** Best-effort client IP (behind a proxy such as Render's). */
export function clientIp(req: Request) {
  return (req.headers.get("x-forwarded-for")?.split(",")[0] || req.headers.get("x-real-ip") || "local").trim().slice(0, 64);
}
