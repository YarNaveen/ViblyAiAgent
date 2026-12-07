import path from "node:path";

/** Runtime configuration. Every provider is optional: without a key that step runs in demo mode. */
export const DATA_DIR = process.env.DATA_DIR || path.join(process.cwd(), "data");
export const MEDIA_DIR = path.join(DATA_DIR, "media");
export const DB_PATH = path.join(DATA_DIR, "outreach.db");

export const env = {
  anthropicModel: process.env.ANTHROPIC_MODEL || "claude-opus-5-5",
  hasAnthropic: Boolean(process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN),
  publicBaseUrl: process.env.PUBLIC_BASE_URL || "",
  placesKey: process.env.GOOGLE_PLACES_API_KEY || "",
  resendKey: process.env.RESEND_API_KEY || "",
  outreachFrom: process.env.OUTREACH_FROM || "",
  outreachReplyTo: process.env.OUTREACH_REPLY_TO || "",
  outreachCompany: process.env.OUTREACH_COMPANY || "MarketMitra AI",
  outreachAddress: process.env.OUTREACH_ADDRESS || "",
  outreachDailyLimit: Number(process.env.OUTREACH_DAILY_LIMIT || 40),
  inboundSecret: process.env.INBOUND_EMAIL_SECRET || "",
  /** Where vendors go after giving their details (e.g. your main MarketMitra app). Optional. */
  mainAppUrl: process.env.MAIN_APP_URL || "",
};

/** Plans the AI may quote to vendors. Keep in sync with what you actually sell. */
export const PLANS = [
  { name: "Starter Campaign", priceInr: 499, period: "per campaign", features: ["2 promotional posters", "1 short promotional video", "2 captions"] },
  { name: "Business Growth", priceInr: 1499, period: "per month", features: ["8 posters", "2 short videos", "Captions, hashtags and a monthly content calendar"] },
  { name: "Marketing Pro", priceInr: 3999, period: "per month", features: ["12 posters", "4 videos", "Stories, strategy and priority revisions"] },
];
