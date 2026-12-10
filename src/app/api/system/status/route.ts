import { authed } from "@/lib/api";
import { env } from "@/lib/config";
import { costSummary } from "@/lib/costs";
import { dbKind } from "@/lib/db";
import { aiStatus } from "@/lib/ai";
import { sendingEnabled } from "@/lib/flags";
import { emailRoute, gmailScriptConfigured, whatsappConfigured } from "@/lib/channels";
import { inboxConfigured, inboxState } from "@/lib/inbox";
import { activeDiscoverySource, SOURCE_LABEL } from "@/lib/outreach/find";

/** Which provider each part of the system uses right now. Never returns secrets. */
export const GET = authed(async () => {
  const ai = await aiStatus();
  const src = await activeDiscoverySource();
  const inbox = await inboxState();
  const ago = (iso: string) => { const m = Math.round((Date.now() - Date.parse(iso)) / 60000); return m < 1 ? "just now" : m < 60 ? `${m} min ago` : `${Math.round(m / 60)} h ago`; };
  return {
    database: dbKind() === "postgres" ? "Supabase Postgres" : "Local SQLite file",
    discovery: SOURCE_LABEL[src],
    ai: ai.message,
    aiState: ai.state,
    email: emailRoute() || "Not set up",
    whatsapp: whatsappConfigured() ? "WhatsApp Cloud API (replies within 24 h)" : env.whatsappNumber ? "Click-to-chat (free): you press Send in WhatsApp; replies arrive on your phone" : "Not set up",
    replies: !inboxConfigured() ? "Email replies: not connected yet (set up the Gmail helper)."
      : inbox?.error ? `Not working: ${inbox.error}`
      : `${gmailScriptConfigured() ? "Reading your Gmail inbox" : `Reading ${env.imapUser.replace(/^(.).*(@.*)$/, "$1…$2")}`}${inbox ? `, checked ${ago(inbox.checkedAt)}` : ", first check pending"}`,
    storage: env.supabaseUrl && env.supabaseServiceKey ? "Supabase Storage" : "Local disk",
    sendingEnabled: await sendingEnabled(),
    costs: await costSummary(),
  };
});
