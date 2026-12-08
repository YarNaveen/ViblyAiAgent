import { HttpError, open } from "@/lib/api";
import { env } from "@/lib/config";
import { audit, get, now, update } from "@/lib/db";
import { verifyMetaSignature } from "@/lib/channels";
import { baseUrl, handleInbound, leadByPhone, suppressPhone, type Lead } from "@/lib/outreach";

/**
 * WhatsApp Cloud API webhook (official Meta API only).
 * GET: Meta's verification handshake (hub.verify_token must equal WHATSAPP_VERIFY_TOKEN).
 * POST: incoming messages, signed with X-Hub-Signature-256 (WHATSAPP_APP_SECRET). Matched to a
 * business by phone number; "STOP" opts them out. Message text is untrusted data.
 */
export const GET = open(async (req) => {
  const u = new URL(req.url);
  if (env.whatsappVerifyToken && u.searchParams.get("hub.mode") === "subscribe" && u.searchParams.get("hub.verify_token") === env.whatsappVerifyToken) {
    return new Response(u.searchParams.get("hub.challenge") || "", { status: 200 });
  }
  throw new HttpError(403, "Forbidden");
});

type WaPayload = { entry?: { changes?: { value?: { messages?: { from: string; id: string; type: string; text?: { body?: string }; button?: { text?: string } }[] } }[] }[] };

export const POST = open(async (req) => {
  const raw = await req.text();
  if (!verifyMetaSignature(raw, req.headers.get("x-hub-signature-256"))) throw new HttpError(401, "Bad signature");
  const p = JSON.parse(raw || "{}") as WaPayload;
  let handled = 0;
  for (const e of p.entry || []) for (const c of e.changes || []) for (const m of c.value?.messages || []) {
    const text = (m.text?.body || m.button?.text || "").trim();
    if (!text) continue;
    // Click-to-chat messages from the sample page carry "(ref xxxxxxxx)": the start of the business's link token.
    const ref = text.match(/\(ref ([A-Za-z0-9_-]{8})\)/)?.[1];
    const lead = (ref ? await get<Lead>("SELECT * FROM leads WHERE substr(token, 1, 8) = ?", ref) : undefined) || (await leadByPhone(m.from));
    if (lead && lead.whatsapp !== m.from) await update("leads", lead.id, { whatsapp: m.from, updated_at: now() });
    if (/^\s*(stop|unsubscribe)\s*$/i.test(text)) await suppressPhone(m.from, "Replied STOP on WhatsApp");
    if (!lead) { await audit("system", "whatsapp.unmatched", null, undefined, { from: m.from.slice(-4) }); continue; }
    await handleInbound(lead, text, "", baseUrl(req), "whatsapp");
    handled++;
  }
  return { ok: true, handled };
});
