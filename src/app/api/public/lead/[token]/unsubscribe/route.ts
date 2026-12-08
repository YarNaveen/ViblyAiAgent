import { open, param } from "@/lib/api";
import { audit, now, update } from "@/lib/db";
import { leadByToken, suppress, suppressPhone } from "@/lib/outreach";

/** One-click unsubscribe (RFC 8058) and the button on /u/[token]. Always succeeds quietly. */
export const POST = open(async (_req, params) => {
  const l = await leadByToken(param(params, "token"));
  if (l) {
    await suppress(l.email, "Unsubscribed via link");
    if (l.whatsapp) await suppressPhone(l.whatsapp, "Unsubscribed via link");
    if (l.status !== "onboarded") await update("leads", l.id, { status: "unsubscribed", updated_at: now() });
    await audit("system", "leads.unsubscribe", null, l.id);
  }
  return { ok: true };
});
