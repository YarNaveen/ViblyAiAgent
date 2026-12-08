import { authed } from "@/lib/api";
import { env } from "@/lib/config";
import { costSummary } from "@/lib/costs";
import { dbKind } from "@/lib/db";
import { aiMode, sendingEnabled } from "@/lib/flags";
import { emailConfigured, whatsappConfigured } from "@/lib/channels";
import { discoverySource, SOURCE_LABEL } from "@/lib/outreach/find";

/** Which provider each part of the system uses right now. Never returns secrets. */
export const GET = authed(async () => {
  const ai = await aiMode();
  const src = discoverySource();
  return {
    database: dbKind() === "postgres" ? "Supabase Postgres" : "Local SQLite file",
    discovery: SOURCE_LABEL[src],
    ai: ai.mode === "claude" ? `Claude (${env.anthropicModel}), budget $${ai.budget}/month, spent $${ai.spent.toFixed(4)}` : `Free template mode: ${ai.reason}`,
    email: emailConfigured() ? "Resend" : "Not set up",
    whatsapp: whatsappConfigured() ? "WhatsApp Cloud API (replies within 24 h)" : env.whatsappNumber ? "Click-to-chat link only (free)" : "Not set up",
    storage: env.supabaseUrl && env.supabaseServiceKey ? "Supabase Storage" : "Local disk",
    sendingEnabled: await sendingEnabled(),
    costs: await costSummary(),
  };
});
