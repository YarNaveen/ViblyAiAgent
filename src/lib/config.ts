import path from "node:path";

/** Runtime configuration. Every provider is optional: without a key that step runs in free mode. */
export const DATA_DIR = process.env.DATA_DIR || path.join(process.cwd(), "data");
export const MEDIA_DIR = path.join(DATA_DIR, "media");
export const DB_PATH = path.join(DATA_DIR, "outreach.db");

const bool = (v: string | undefined, fallback: boolean) => (v == null || v === "" ? fallback : /^(1|true|yes|on)$/i.test(v.trim()));
const num = (v: string | undefined, fallback: number) => (v == null || v === "" || Number.isNaN(Number(v)) ? fallback : Number(v));

/** The assistant's name, shown and spoken in the app (the product itself stays Vibly). */
export const ASSISTANT_NAME = process.env.NEXT_PUBLIC_ASSISTANT_NAME || process.env.ASSISTANT_NAME || "FRIDAY";

export const env = {
  anthropicModel: process.env.ANTHROPIC_MODEL || "claude-opus-5-5",
  hasAnthropic: Boolean(process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN),
  /**
   * Monthly spending cap for Claude, in US dollars. 0 (the default) = free template mode:
   * the app never calls Claude, even when a key is present. Can be changed in the app by an owner.
   */
  aiBudgetUsd: num(process.env.AI_BUDGET_USD, 0),
  publicBaseUrl: process.env.PUBLIC_BASE_URL || "",
  placesKey: process.env.GOOGLE_PLACES_API_KEY || "",
  /** Free business discovery from OpenStreetMap when no Google key is set ("osm"), or sample data ("demo"). */
  discoverySource: (process.env.DISCOVERY_SOURCE || "").toLowerCase(),
  overpassUrl: process.env.OVERPASS_URL || "https://overpass-api.de/api/interpreter",
  nominatimUrl: process.env.NOMINATIM_URL || "https://nominatim.openstreetmap.org",
  resendKey: process.env.RESEND_API_KEY || "",
  resendWebhookSecret: process.env.RESEND_WEBHOOK_SECRET || "",
  outreachFrom: process.env.OUTREACH_FROM || process.env.SMTP_USER || "",
  /** Free email through your own Gmail (500/day): SMTP_USER = your address, SMTP_PASS = a Gmail app password. */
  smtpHost: process.env.SMTP_HOST || "smtp.gmail.com",
  smtpPort: num(process.env.SMTP_PORT, 465),
  smtpUser: process.env.SMTP_USER || "",
  /** Brevo (free, 300 emails/day) sends over HTTPS, so it works where mail ports are blocked (e.g. Render's free plan). */
  brevoKey: process.env.BREVO_API_KEY || "",
  smtpPass: (process.env.SMTP_PASS || "").replace(/\s+/g, ""),
  /**
   * Test mode: every outgoing email goes to OUTREACH_TEST_EMAIL and every WhatsApp link opens
   * OUTREACH_TEST_PHONE instead of the real business. On whenever a test recipient is set,
   * unless OUTREACH_TEST_MODE=false.
   */
  testEmail: (process.env.OUTREACH_TEST_EMAIL || "").trim(),
  testPhone: (process.env.OUTREACH_TEST_PHONE || "").replace(/[^\d]/g, ""),
  testMode: bool(process.env.OUTREACH_TEST_MODE, Boolean(process.env.OUTREACH_TEST_EMAIL || process.env.OUTREACH_TEST_PHONE)),
  outreachReplyTo: process.env.OUTREACH_REPLY_TO || "",
  outreachCompany: process.env.OUTREACH_COMPANY || "Vibly",
  outreachAddress: process.env.OUTREACH_ADDRESS || "",
  /** Resend's free plan allows 100 emails a day; stay safely under it. */
  outreachDailyLimit: Math.min(num(process.env.OUTREACH_DAILY_LIMIT, 40), 100),
  /** Daily cap for each self-signed-up workspace, so one account can't use the whole shared limit. */
  workspaceDailyLimit: Math.max(1, num(process.env.OUTREACH_WORKSPACE_DAILY_LIMIT, 15)),
  /**
   * Master switch for anything leaving the server (email, WhatsApp). Off by default: approved
   * messages wait in the queue until an owner turns sending on. Can be changed in the app.
   */
  sendingEnabled: bool(process.env.OUTREACH_SENDING_ENABLED, false),
  inboundSecret: process.env.INBOUND_EMAIL_SECRET || "",
  /**
   * Reading replies: the app checks this mailbox (IMAP, e.g. Gmail with an app password) for
   * emails from businesses and adds them to the conversation. Falls back to SMTP_USER/SMTP_PASS.
   */
  /** Gmail through a Google Apps Script web app (free, HTTPS): sends from your Gmail and reads replies. See scripts/gmail-sender.gs. */
  gmailScriptUrl: (process.env.GMAIL_SCRIPT_URL || "").trim(),
  gmailScriptSecret: (process.env.GMAIL_SCRIPT_SECRET || "").trim(),
  imapHost: process.env.IMAP_HOST || "imap.gmail.com",
  imapUser: process.env.IMAP_USER || process.env.SMTP_USER || "",
  imapPass: (process.env.IMAP_PASS || process.env.SMTP_PASS || "").replace(/\s+/g, ""),
  /** Days without a reply before a follow-up draft is prepared (still needs approval). 0 = off. */
  followupDays: num(process.env.FOLLOWUP_DAYS, 4),
  maxFollowups: num(process.env.MAX_FOLLOWUPS, 1),
  /** WhatsApp Cloud API (official). Without a token, WhatsApp runs in free click-to-chat mode only. */
  whatsappNumber: (process.env.WHATSAPP_NUMBER || "").replace(/[^\d]/g, ""),
  whatsappToken: process.env.WHATSAPP_TOKEN || "",
  whatsappPhoneId: process.env.WHATSAPP_PHONE_NUMBER_ID || "",
  whatsappAppSecret: process.env.WHATSAPP_APP_SECRET || "",
  whatsappVerifyToken: process.env.WHATSAPP_VERIFY_TOKEN || "",
  /** Supabase Storage for media (free 1 GB). Without these, media stays on the local disk. */
  supabaseUrl: (process.env.SUPABASE_URL || "").replace(/\/$/, ""),
  supabaseServiceKey: process.env.SUPABASE_SERVICE_ROLE_KEY || "",
  supabaseBucket: process.env.SUPABASE_BUCKET || "media",
  loginAttempts: num(process.env.LOGIN_RATE_LIMIT, 10),
  /** Where vendors go after giving their details (e.g. your main website). Optional. */
  mainAppUrl: process.env.MAIN_APP_URL || "",
};

/** List prices in USD per million tokens (input, output) and the cache-read multiplier of input. */
export const MODEL_PRICES: Record<string, { input: number; output: number; cacheRead: number }> = {
  "claude-opus-5-5": { input: 4, output: 20, cacheRead: 0.05 },
  "claude-sonnet-5-5": { input: 2, output: 10, cacheRead: 0.05 },
  "claude-haiku-5-5": { input: 0.1, output: 0.5, cacheRead: 0.1 },
  "claude-fable-5-2": { input: 8, output: 40, cacheRead: 0.025 },
  // Paid-tier list prices (only used when GEMINI_TIER / GROQ_TIER = paid). Check the current
  // price pages before relying on them; on the free tier these calls cost $0.
  "gemini-3.5-flash": { input: 0.5, output: 3, cacheRead: 0.1 },
  "gemini-3.5-flash-lite": { input: 0.1, output: 0.4, cacheRead: 0.25 },
  "openai/gpt-oss-120b": { input: 0.15, output: 0.6, cacheRead: 1 },
  "openai/gpt-oss-20b": { input: 0.075, output: 0.3, cacheRead: 1 },
};
