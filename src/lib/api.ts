import { NextResponse } from "next/server";
import { userFromRequest, type User } from "./auth";

export class HttpError extends Error {
  constructor(public status: number, message: string) { super(message); }
}
type Params = Record<string, string | string[]>;
type RouteContext = { params: Promise<Params> };

function fail(e: unknown) {
  if (e instanceof HttpError) return NextResponse.json({ error: e.message }, { status: e.status });
  console.error("[api]", e);
  return NextResponse.json({ error: e instanceof Error ? e.message : "Unexpected error" }, { status: 500 });
}
const wrap = (res: unknown) => (res instanceof Response ? res : NextResponse.json(res ?? { ok: true }));

/** Team-only route. */
export function authed(fn: (ctx: { user: User; req: Request; params: Params }) => unknown) {
  return async (req: Request, ctx: RouteContext) => {
    try {
      const user = userFromRequest(req);
      if (!user) throw new HttpError(401, "Please sign in");
      return wrap(await fn({ user, req, params: ctx?.params ? await ctx.params : {} }));
    } catch (e) {
      return fail(e);
    }
  };
}
/** Public route (vendor links, webhooks). */
export function open(fn: (req: Request, params: Params) => unknown) {
  return async (req: Request, ctx: RouteContext) => {
    try {
      return wrap(await fn(req, ctx?.params ? await ctx.params : {}));
    } catch (e) {
      return fail(e);
    }
  };
}
export async function body<T = Record<string, unknown>>(req: Request): Promise<T> {
  try { return (await req.json()) as T; } catch { throw new HttpError(400, "Invalid JSON body"); }
}
export const str = (v: unknown, max = 5000) => (typeof v === "string" ? v.slice(0, max).trim() : "");
export const param = (p: Params, k: string) => { const v = p[k]; return Array.isArray(v) ? v.join("/") : v || ""; };
export const ok = (data: unknown, init?: ResponseInit) => NextResponse.json(data, init);
