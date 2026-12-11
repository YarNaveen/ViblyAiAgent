import { authed } from "@/lib/api";
import { env } from "@/lib/config";
import { whatsappConfigured } from "@/lib/channels";
import { baseUrl } from "@/lib/outreach";

/**
 * For the "Connect WhatsApp" guide in Settings: which of the settings are filled in (never their
 * values) and the webhook address to paste into Meta.
 */
export const GET = authed(async ({ req }) => ({
  connected: whatsappConfigured() && Boolean(env.whatsappAppSecret && env.whatsappVerifyToken),
  set: {
    WHATSAPP_TOKEN: Boolean(env.whatsappToken),
    WHATSAPP_PHONE_NUMBER_ID: Boolean(env.whatsappPhoneId),
    WHATSAPP_APP_SECRET: Boolean(env.whatsappAppSecret),
    WHATSAPP_VERIFY_TOKEN: Boolean(env.whatsappVerifyToken),
    WHATSAPP_NUMBER: Boolean(env.whatsappNumber),
  },
  webhookUrl: `${baseUrl(req)}/api/whatsapp/webhook`,
}));
