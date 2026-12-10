import crypto from "node:crypto";
import { NextResponse } from "next/server";
import type { z } from "zod";
import { userFromRequest, type User } from "./auth";
import { can, type Permission } from "./rbac";

export class HttpError extends Error {
  /** `code` lets the page react to a known case (e.g. "unverified") without matching on words. */
  constructor(public status: number, message: string, public code?: string) { super(message); }
}
type Params = Record<string, string | string[]>;
type RouteContext = { params: Promise<Params> };

/** Known errors keep their message; anything unexpected gets a generic message and a reference id (details stay in the server log). */
export function fail(e: unknown) {
  if (e instanceof HttpError) return NextResponse.json(e.code ? { error: e.message, code: e.code } : { error: e.message }, { status: e.status });
  const ref = crypto.randomBytes(4).toString("hex");
  console.error(`[api] ${ref}`, e);
  return NextResponse.json({ error: `Something went wrong. Please try again. (ref ${ref})` }, { status: 500 });
}
const wrap = (res: unknown) => (res instanceof Response ? res : NextResponse.json(res ?? { ok: true }));

/** Team-only route. `permission` defaults to "view" (any signed-in team member). */
export function authed(fn: (ctx: { user: User; req: Request; params: Params }) => unknown, permission: Permission = "view") {
  return async (req: Request, ctx: RouteContext) => {
    try {
      const user = await userFromRequest(req);
      if (!user) throw new HttpError(401, "Please sign in");
      if (!can(user.role, permission)) throw new HttpError(403, "Your role doesn't allow this. Ask the workspace owner.");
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
/** Parse and validate a JSON body with a zod schema; the first problem becomes a 400 message. */
export async function parseBody<S extends z.ZodType>(req: Request, schema: S): Promise<z.infer<S>> {
  const r = schema.safeParse(await body(req));
  if (!r.success) {
    const i = r.error.issues[0];
    throw new HttpError(400, i ? `${i.path.join(".") || "body"}: ${i.message}` : "Invalid request");
  }
  return r.data;
}
export const str = (v: unknown, max = 5000) => (typeof v === "string" ? v.slice(0, max).trim() : "");
export const param = (p: Params, k: string) => { const v = p[k]; return Array.isArray(v) ? v.join("/") : v || ""; };
export const ok = (data: unknown, init?: ResponseInit) => NextResponse.json(data, init);
