"use client";
import { useCallback, useEffect, useState } from "react";

/** Browser-side API helper. Throws ApiError with the server's message. */
export class ApiError extends Error {
  constructor(public status: number, message: string, public code?: string) {
    super(message);
  }
}

export async function api<T = unknown>(path: string, opts: { method?: string; body?: unknown; form?: FormData } = {}): Promise<T> {
  const res = await fetch(path, {
    method: opts.method || (opts.body || opts.form ? "POST" : "GET"),
    headers: opts.form ? undefined : opts.body ? { "Content-Type": "application/json" } : undefined,
    body: opts.form ?? (opts.body ? JSON.stringify(opts.body) : undefined),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401 && typeof window !== "undefined" && !/^\/(login|reset)/.test(location.pathname)) location.href = "/login";
    throw new ApiError(res.status, json.error || `Request failed (${res.status})`, json.code);
  }
  return json as T;
}

/**
 * Last response per GET path, kept in memory for this browser tab. Opening a page again shows
 * these numbers at once while fresh ones load in the background (stale-while-revalidate).
 */
const cache = new Map<string, unknown>();
/** Forget cached responses (on sign-out, so the next person never sees them). */
export const clearApiCache = () => cache.clear();

export function useApi<T>(path: string | null) {
  const [data, setDataState] = useState<T | null>(() => (path ? ((cache.get(path) as T | undefined) ?? null) : null));
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(Boolean(path) && !(path && cache.has(path)));
  const setData = useCallback((v: T | null | ((prev: T | null) => T | null)) => {
    setDataState((prev) => {
      const next = typeof v === "function" ? (v as (p: T | null) => T | null)(prev) : v;
      if (path) { if (next === null) cache.delete(path); else cache.set(path, next); }
      return next;
    });
  }, [path]);
  const load = useCallback(async (p: string) => {
    setLoading(true);
    try {
      const d = await api<T>(p);
      cache.set(p, d);
      setDataState(d);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => {
    if (!path) return;
    let live = true;
    // Show what we had for this path (if anything) straight away, then refresh it.
    if (cache.has(path)) queueMicrotask(() => { if (live) setDataState(cache.get(path) as T); });
    api<T>(path).then((d) => { cache.set(path, d); if (live) { setDataState(d); setError(null); } }).catch((e) => { if (live) setError(e instanceof Error ? e.message : String(e)); }).finally(() => { if (live) setLoading(false); });
    return () => { live = false; };
  }, [path]);
  const reload = useCallback(() => (path ? load(path) : Promise.resolve()), [path, load]);
  return { data, error, loading, reload, setData };
}

export const timeAgo = (iso: string) => {
  const s = (Date.now() - new Date(iso).getTime()) / 1000;
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return `${Math.floor(s / 86400)}d ago`;
};
