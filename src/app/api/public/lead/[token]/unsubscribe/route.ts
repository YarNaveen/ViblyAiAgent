import { open, param } from "@/lib/api";
import { audit, now, update } from "@/lib/db";
import { leadByToken, suppress } from "@/lib/outreach";

/** One-click unsubscribe (RFC 8058) and the button on /u/[token]. Always succeeds quietly. */
export const POST = open((_req, params) => {
  const l = leadByToken(param(params, "token"));
  if (l) {
    suppress(l.email, "Unsubscribed via link");
    if (l.status !== "onboarded") update("leads", l.id, { status: "unsubscribed", updated_at: now() });
    audit("system", "leads.unsubscribe", null, l.id);
  }
  return { ok: true };
});
