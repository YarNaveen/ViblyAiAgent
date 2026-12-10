import { AiBusyError, aiStatus } from "./ai";
import { GROUNDING_QUOTA } from "./outreach/gemini-search";
import { geminiGroundedSearch, geminiModel, geminiProvider } from "./ai/gemini";
import { groqModel, groqProvider, groqSdk, groqWhisperModel } from "./ai/groq";
import { anthropicProvider, anthropicSdk, claudeFastModel, claudeSearchModel } from "./ai/anthropic";
import { GoogleGenAI, ThinkingLevel } from "@google/genai";
import { env } from "./config";
import { emailConfigured, gmailScript, gmailScriptConfigured, whatsappConfigured } from "./channels";
import { aiBudgetUsd, aiSpentThisMonth, sendingEnabled, testModeOn } from "./flags";
import { discoverySource, SOURCE_LABEL } from "./outreach/find";
import { tomtomConfigured } from "./outreach/tomtom";

/**
 * Honest health checks, one per provider. Each check makes a free metadata call (no tokens, no
 * messages): it proves the key works and the model exists, not just that a key is present.
 * Results are cached for a minute so opening Settings never burns quota. Never returns secrets.
 */
export type Health = { key: string; label: string; state: "ok" | "warn" | "off" | "error"; detail: string; checkedAt: string };

let cache: { at: number; items: Health[] } | null = null;
const TTL = 60_000;

const msg = (e: unknown) => {
  const s = (e as { status?: number })?.status;
  const m = e instanceof Error ? e.message : String(e);
  if (s === 401 || s === 403 || /API key not valid|invalid api key|unauthorized/i.test(m)) return "the key was rejected (check or rotate it)";
  if (s === 429) return /quota/i.test(m) ? "free quota used up for now" : "rate-limited right now";
  if (s === 503 || s === 529) return "busy right now (high demand at the provider); the agent uses the fallback meanwhile";
  const flat = m.replace(/\\+n/g, " ").replace(/\\+"/g, '"');
  const inner = [...flat.matchAll(/"message"\s*:\s*"([^"]*)"/g)].map((x) => x[1]).filter((x) => x && !x.trim().startsWith("{")).pop();
  return (inner || m).replace(/\\n/g, " ").replace(/\s+/g, " ").slice(0, 160);
};
const timed = <T,>(p: Promise<T>, ms = 8000) => Promise.race([p, new Promise<never>((_, rej) => setTimeout(() => rej(new Error("timed out")), ms))]);

async function checkGemini(now: string): Promise<Health> {
  const base = { key: "gemini", label: "Gemini brain", checkedAt: now };
  if (!geminiProvider.configured()) return { ...base, state: "off", detail: "GEMINI_API_KEY is not set" };
  try {
    const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || "" });
    // A tiny real generation: model metadata can be listed for models that new keys can no longer use.
    await timed(ai.models.generateContent({ model: geminiModel(), contents: "Reply with OK.", config: { maxOutputTokens: 64, thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } } }), 30000);
    return { ...base, state: "ok", detail: `${geminiModel()} answered${geminiProvider.free() ? " (free tier)" : ""}` };
  } catch (e) {
    const busy = [429, 503, 529].includes(Number((e as { status?: number })?.status));
    return { ...base, state: busy ? "warn" : "error", detail: `${geminiModel()}: ${msg(e)}` };
  }
}

async function checkClaude(now: string): Promise<Health | null> {
  const base = { key: "claude", label: "Claude brain", checkedAt: now };
  if (!anthropicProvider.configured()) return null;
  try {
    // models.list is free: it proves the key works and the chosen models exist, without spending tokens.
    const ids = new Set<string>();
    for await (const m of anthropicSdk().models.list({ limit: 100 })) ids.add(m.id);
    const missing = [anthropicProvider.model, claudeFastModel(), claudeSearchModel()].filter((m) => !ids.has(m));
    if (missing.length) return { ...base, state: "error", detail: `Not offered on this Anthropic account: ${missing.join(", ")} (set ANTHROPIC_MODEL / ANTHROPIC_FAST_MODEL / ANTHROPIC_SEARCH_MODEL)` };
    const [budget, spent] = await Promise.all([aiBudgetUsd(), aiSpentThisMonth()]);
    if (budget <= 0) return { ...base, state: "warn", detail: `Key works (${anthropicProvider.model}); paused because the monthly AI budget is $0` };
    if (spent >= budget) return { ...base, state: "warn", detail: `Key works; paused because this month's budget ($${budget}) is used up` };
    return { ...base, state: "ok", detail: `${anthropicProvider.model} available; $${spent.toFixed(2)} of $${budget} used this month` };
  } catch (e) {
    return { ...base, state: "error", detail: `Claude: ${msg(e)}` };
  }
}

async function checkGroq(now: string): Promise<Health[]> {
  const llm = { key: "groq", label: "Groq fallback brain", checkedAt: now };
  const stt = { key: "voice", label: "Groq voice (Whisper)", checkedAt: now };
  if (!groqProvider.configured()) return [{ ...llm, state: "off", detail: "GROQ_API_KEY is not set" }, { ...stt, state: "off", detail: "Using the browser's speech recognition" }];
  try {
    const list = await timed(groqSdk().models.list());
    const ids = new Set((list.data || []).map((m: { id: string }) => m.id));
    return [
      ids.has(groqModel()) ? { ...llm, state: "ok", detail: `${groqModel()} available` } : { ...llm, state: "error", detail: `${groqModel()} is not offered on this Groq account; set GROQ_MODEL` },
      ids.has(groqWhisperModel()) ? { ...stt, state: "ok", detail: `${groqWhisperModel()} available` } : { ...stt, state: "error", detail: `${groqWhisperModel()} is not offered on this Groq account` },
    ];
  } catch (e) {
    return [{ ...llm, state: "error", detail: `Groq: ${msg(e)}` }, { ...stt, state: "error", detail: `Groq: ${msg(e)}` }];
  }
}

async function checkEmail(now: string): Promise<Health> {
  if (gmailScriptConfigured()) {
    const g = { key: "email", label: "Email (your Gmail, free)", checkedAt: now };
    try {
      // Asks the helper who it sends as and how many emails are left today (no email is sent).
      const r = await timed(gmailScript<{ email?: string; left?: number }>("ping", {}, 20000), 20000);
      if (!r.ok) return { ...g, state: "error", detail: `Gmail helper: ${r.error || "no answer"}` };
      return { ...g, state: "ok", detail: `Sending from ${r.email} · ${r.left ?? "?"} emails left today${(await sendingEnabled()) ? "" : " (sending switch is off)"}.` };
    } catch (e) {
      return { ...g, state: "error", detail: `Gmail helper: ${msg(e)}` };
    }
  }
  if (env.brevoKey) {
    const b = { key: "email", label: "Email (Brevo, free)", checkedAt: now };
    const test = (await testModeOn()) ? ` Test mode: every email goes to ${env.testEmail || "(OUTREACH_TEST_EMAIL not set)"}.` : "";
    try {
      // Reads the account only (no email is sent).
      const r = await timed(fetch("https://api.brevo.com/v3/account", { headers: { "api-key": env.brevoKey, accept: "application/json" } }));
      if (!r.ok) return { ...b, state: "error", detail: r.status === 401 ? "Brevo rejected the API key (check BREVO_API_KEY)" : `Brevo answered HTTP ${r.status}` };
      const from = env.outreachFrom || env.smtpUser;
      return { ...b, state: from ? "ok" : "warn", detail: from ? `Ready to send as ${from} (300 a day free; the sender must be verified in Brevo)${(await sendingEnabled()) ? "" : " (sending switch is off)"}.${test}` : "Set OUTREACH_FROM to the sender address you verified in Brevo" };
    } catch (e) {
      return { ...b, state: "error", detail: `Brevo: ${msg(e)}` };
    }
  }
  if (env.smtpUser) {
    const g = { key: "email", label: "Email (Gmail, free)", checkedAt: now };
    const test = (await testModeOn()) ? ` Test mode: every email goes to ${env.testEmail || "(OUTREACH_TEST_EMAIL not set)"}.` : "";
    if (!env.smtpPass) return { ...g, state: "warn", detail: `Add a Gmail app password as SMTP_PASS in .env.local to send from ${env.smtpUser}.${test}` };
    try {
      const nodemailer = (await import("nodemailer")).default;
      // Logs in only (no email is sent) to confirm the app password works.
      await timed(nodemailer.createTransport({ host: env.smtpHost, port: env.smtpPort, secure: env.smtpPort === 465, auth: { user: env.smtpUser, pass: env.smtpPass } }).verify());
      return { ...g, state: "ok", detail: `Ready to send from ${env.smtpUser} (about 500 a day)${(await sendingEnabled()) ? "" : " (sending switch is off)"}.${test}` };
    } catch (e) {
      return { ...g, state: "error", detail: /Invalid login|BadCredentials|535/i.test(msg(e)) ? "Gmail refused the login: check the app password (SMTP_PASS)" : `Gmail: ${msg(e)}` };
    }
  }
  const base = { key: "email", label: "Email (Resend)", checkedAt: now };
  if (!env.resendKey) return { ...base, state: "off", detail: "RESEND_API_KEY is not set" };
  try {
    const r = await timed(fetch("https://api.resend.com/domains", { headers: { Authorization: `Bearer ${env.resendKey}` } }));
    if (!r.ok) return { ...base, state: "error", detail: r.status === 401 || r.status === 403 ? "the key was rejected (check or rotate it)" : `Resend answered HTTP ${r.status}` };
    const j = (await r.json()) as { data?: { name: string; status: string }[] };
    const domains = j.data || [];
    const fromDomain = (env.outreachFrom.match(/@([^>\s]+)/)?.[1] || "").toLowerCase();
    const verified = domains.filter((d) => d.status === "verified").map((d) => d.name.toLowerCase());
    if (!verified.length) return { ...base, state: "warn", detail: "Key works, but no sending domain is verified in Resend yet" };
    if (!env.outreachFrom) return { ...base, state: "warn", detail: `Verified: ${verified.join(", ")}. Set OUTREACH_FROM (e.g. hello@${verified[0]})` };
    if (!verified.includes(fromDomain)) return { ...base, state: "warn", detail: `OUTREACH_FROM uses ${fromDomain || "no domain"}, which is not verified in Resend` };
    return { ...base, state: "ok", detail: `Ready to send from ${fromDomain}${(await sendingEnabled()) ? "" : " (sending switch is off)"}` };
  } catch (e) {
    return { ...base, state: "error", detail: `Resend: ${msg(e)}` };
  }
}

async function checkWhatsApp(now: string): Promise<Health> {
  const base = { key: "whatsapp", label: "WhatsApp", checkedAt: now };
  if (whatsappConfigured()) return { ...base, state: "ok", detail: "WhatsApp Cloud API configured (replies within 24 h of a customer message)" };
  if (env.whatsappNumber) return { ...base, state: "ok", detail: `Free click-to-chat: each draft has an "Open in WhatsApp" button you send from your own phone${(await testModeOn()) ? ` (test mode: opens ${env.testPhone || "no test number"})` : ""}` };
  return { ...base, state: "off", detail: "Not set up" };
}

/**
 * Is Google Search grounding usable with this key? Plain Gemini calls can work while grounding has
 * no quota, so this makes one tiny grounded request, at most every 6 hours.
 */
let grounding: { at: number; ok: boolean; detail: string } | null = null;
async function groundingProbe() {
  if (grounding && Date.now() - grounding.at < 6 * 3600_000) return grounding;
  try {
    await timed(geminiGroundedSearch("What is the capital city of Telangana? One word."), 20000);
    grounding = { at: Date.now(), ok: true, detail: "" };
  } catch (e) {
    const quota = e instanceof AiBusyError && !e.retryAfterSec && /quota/i.test(e.message);
    grounding = { at: Date.now(), ok: false, detail: quota ? GROUNDING_QUOTA : `Google Search grounding: ${msg(e)}` };
  }
  return grounding;
}

async function checkDiscovery(now: string, gemini: Health, claude: Health | null, groq: Health): Promise<Health> {
  const base = { key: "discovery", label: "Business discovery", checkedAt: now };
  const src = discoverySource();
  if (src === "demo") return { ...base, state: "warn", detail: "Sample businesses only (DISCOVERY_SOURCE=demo)" };
  if (src === "gemini_search") {
    const ai = await aiStatus();
    if (gemini.state !== "ok") return { ...base, state: gemini.state === "warn" ? "warn" : "error", detail: `${SOURCE_LABEL[src]}: ${gemini.detail}` };
    const g = await groundingProbe();
    if (!g.ok) return { ...base, state: "error", detail: g.detail };
    return { ...base, state: ai.state === "ready" ? "ok" : "warn", detail: ai.state === "ready" ? `${SOURCE_LABEL[src]}; contacts are verified on each business's own website` : ai.message };
  }
  if (src === "claude_search") {
    if (!claude) return { ...base, state: "error", detail: "Claude web search needs ANTHROPIC_API_KEY" };
    if (claude.state === "warn" && env.discoverySource !== "claude_search") return { ...base, state: "warn", detail: `Claude web search is paused (${claude.detail.replace(/^.*paused because /, "")}); using ${groqProvider.configured() ? "free web search via Groq" : "OpenStreetMap (free)"} meanwhile` };
    if (claude.state !== "ok") return { ...base, state: claude.state === "warn" ? "warn" : "error", detail: `${SOURCE_LABEL[src]}: ${claude.detail}` };
    return { ...base, state: "ok", detail: `${SOURCE_LABEL[src]}, about $0.10-0.25 per search run; contacts are verified on each business's own website` };
  }
  if (src === "free") {
    const parts = [tomtomConfigured() ? "TomTom map listings" : "", groqProvider.configured() ? "Groq web search" : "", "OpenStreetMap"].filter(Boolean);
    return { ...base, state: "ok", detail: `Free, $0: ${parts.join(" + ")}. Each business links to Google Maps; contacts are verified on its own website.${tomtomConfigured() ? "" : " Add a free TOMTOM_API_KEY for more map listings with phone numbers."}` };
  }
  if (src === "groq_search") {
    if (groq.state !== "ok") return { ...base, state: "warn", detail: `${SOURCE_LABEL[src]}: ${groq.detail}; OpenStreetMap is used meanwhile` };
    return { ...base, state: "ok", detail: `${SOURCE_LABEL[src]}, $0; contacts are verified on each business's own website. If Groq's free daily limit runs out, OpenStreetMap is used.` };
  }
  if (src === "osm") return { ...base, state: "warn", detail: "OpenStreetMap (free); its public servers are often overloaded" };
  return { ...base, state: "ok", detail: SOURCE_LABEL[src] };
}

export async function healthChecks(force = false): Promise<Health[]> {
  if (!force && cache && Date.now() - cache.at < TTL) return cache.items;
  const now = new Date().toISOString();
  const [claude, gemini, groq, email] = await Promise.all([checkClaude(now), checkGemini(now), checkGroq(now), checkEmail(now)]);
  const items = [...(claude ? [claude] : []), gemini, ...groq, await checkDiscovery(now, gemini, claude, groq[0]), email, await checkWhatsApp(now)];
  if (!emailConfigured() && email.state === "ok") email.state = "warn";
  cache = { at: Date.now(), items };
  return items;
}
