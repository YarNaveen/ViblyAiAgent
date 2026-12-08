import { authed } from "@/lib/api";
import { env } from "@/lib/config";
import { costSummary } from "@/lib/costs";
import { dbKind } from "@/lib/db";
import { aiStatus } from "@/lib/ai";
import { sendingEnabled } from "@/lib/flags";
import { emailConfigured, whatsappConfigured } from "@/lib/channels";
import { activeDiscoverySource, SOURCE_LABEL } from "@/lib/outreach/find";

/** Which provider each part of the system uses right now. Never returns secrets. */
export const GET = authed(async () => {
  const ai = await aiStatus();
  const src = await activeDiscoverySource();
  return {
    database: dbKind() === "postgres" ? "Supabase Postgres" : "Local SQLite file",
    discovery: SOURCE_LABEL[src],
    ai: ai.message,
    aiState: ai.state,
    email: emailConfigured() ? "Resend" : "Not set up",
    whatsapp: whatsappConfigured() ? "WhatsApp Cloud API (replies within 24 h)" : env.whatsappNumber ? "Click-to-chat link only (free)" : "Not set up",
    storage: env.supabaseUrl && env.supabaseServiceKey ? "Supabase Storage" : "Local disk",
    sendingEnabled: await sendingEnabled(),
    costs: await costSummary(),
  };
});
