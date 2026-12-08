import crypto from "node:crypto";
import { AiBusyError, aiStatus, recordAiUsage, AiUnavailableError, aiRequestsToday, dailyRequestCap } from "../ai";
import { geminiGroundedSearch, geminiProvider } from "../ai/gemini";
import { anthropicProvider, claudeWebSearch, WEB_SEARCH_USD } from "../ai/anthropic";
import { groqProvider, groqWebSearch } from "../ai/groq";
import { recordCost } from "../costs";
import { aiBudgetUsd, aiSpentThisMonth } from "../flags";
import { detectIndustry } from "../playbooks";
import { safeUrl } from "../web";
import type { FoundBusiness } from "./find";

/**
 * Business discovery with a web-searching AI:
 *  - "gemini_search": Gemini + Google Search grounding (free tier, when the key's quota includes it)
 *  - "groq_search": Groq + its built-in web search (free tier, within Groq's daily limits)
 *  - "claude_search": Claude + Anthropic web search (paid: tokens + $0.01 per search, from the AI budget)
 *
 * The AI searches the web for real, operating local businesses and returns what the search
 * results show. Everything it returns is treated as UNVERIFIED until our own crawler confirms it
 * on the business's official website (see `enrich` in ./find): a phone number or email that the
 * site itself shows is marked "verified on site"; anything else keeps the label "search only".
 * Nothing here contacts anyone. Each lead keeps the source URL the information came from.
 */
type Raw = { name?: string; category?: string; address?: string; area?: string; phone?: string; website?: string; email?: string; source_url?: string; description?: string };
type Engine = "gemini_search" | "claude_search" | "groq_search";

export const GROUNDING_QUOTA = "Google Search grounding is not available on this Gemini key's free quota (Google answered: exceeded your current quota). To use it, enable billing on the Google AI Studio project; or add GOOGLE_PLACES_API_KEY, or set DISCOVERY_SOURCE=claude_search or osm. Nothing was searched or charged.";

const cache = new Map<string, { at: number; items: FoundBusiness[] }>();
const TTL = 30 * 60_000;
const SYSTEM = "You are a careful business researcher for an Indian marketing agency. You report only what your search results show.";

function parseArray(text: string): Raw[] {
  const t = text.replace(/```(?:json)?/gi, "").trim();
  const s = t.indexOf("["), e = t.lastIndexOf("]");
  if (s < 0 || e <= s) return [];
  try {
    const v = JSON.parse(t.slice(s, e + 1));
    return Array.isArray(v) ? v.filter((x) => x && typeof x === "object") : [];
  } catch {
    return [];
  }
}

const clean = (v: unknown, max = 300) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "");
const plausiblePhone = (p: string) => p.replace(/\D/g, "").length >= 10 && p.replace(/\D/g, "").length <= 13;
const plausibleEmail = (e: string) => /^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(e) && !/example\.|yourdomain|domain\.com/i.test(e);

const promptFor = (textQuery: string, n: number, tool: string) => `Use ${tool} to find up to ${n} real, currently operating local businesses for: "${textQuery}".
Only include businesses that the search results show actually exist at that location. Prefer small and medium local businesses over large national chains.
Return ONLY a JSON array (no prose), each item:
{"name": "...", "category": "...", "address": "full street address", "area": "locality or neighbourhood", "phone": "public business phone as shown, or empty", "website": "official website URL, or empty", "email": "public business email as shown, or empty", "source_url": "the web page where you found this business", "description": "one short sentence on what they sell"}
Rules: copy contact details exactly as published; never guess or construct a phone number, email or website. Leave a field empty when the search results don't show it. Do not include social-media pages as the website.`;

const DIRECTORY = /facebook\.com|instagram\.com|justdial|indiamart|sulekha|google\.|magicpin|exa\.ai|tradeindia|yelp|zomato|swiggy|wikipedia|youtube|linkedin|twitter|x\.com|asklaila|grotal|nearbuy|dialindia|yellowpages|tripadvisor/i;
const GENERIC = /^(jewell?ers?|jewell?ery|shop|store|stores|showroom|traders?|enterprises?|private|limited|india|merchant|gold|silver|sons|and|the)$/;

/**
 * The search often cites the business's own site as the source but leaves "website" empty. Use the
 * source page's home page as the website only when its domain clearly carries the business's name
 * (e.g. "K Gangadhar Jewellers" -> kgangadharjewellers.in), never for directories.
 */
export function siteFromSource(name: string, sourceUrl: string): string {
  if (!sourceUrl || DIRECTORY.test(sourceUrl)) return "";
  let host = "";
  try { host = new URL(sourceUrl).hostname.toLowerCase(); } catch { return ""; }
  const label = host.replace(/^www\./, "").split(".")[0].replace(/[^a-z0-9]/g, "");
  const words = name.toLowerCase().replace(/[^a-z0-9 ]/g, " ").split(/\s+/).filter((w) => w.length >= 4 && !GENERIC.test(w));
  const squashed = name.toLowerCase().replace(/[^a-z0-9]/g, "");
  if (label.length >= 5 && (squashed.includes(label) || words.some((w) => label.includes(w)))) return `https://${host}`;
  return "";
}

/** Turns the AI's JSON answer into leads, dropping anything implausible. Exported for tests. */
export function toBusinesses(text: string, evidence: string[], category: string, n: number, source: Engine): FoundBusiness[] {
  const seen = new Set<string>();
  const items: FoundBusiness[] = [];
  for (const x of parseArray(text)) {
    const name = clean(x.name, 160);
    if (!name || seen.has(name.toLowerCase())) continue;
    seen.add(name.toLowerCase());
    const address = clean(x.address);
    const sourceUrl = safeUrl(clean(x.source_url, 600)) ? clean(x.source_url, 600) : evidence[0] || "";
    const website = (safeUrl(clean(x.website, 400)) && !DIRECTORY.test(String(x.website)) ? clean(x.website, 400) : "") || siteFromSource(name, sourceUrl);
    const phone = plausiblePhone(clean(x.phone, 40)) ? clean(x.phone, 40) : "";
    const email = plausibleEmail(clean(x.email, 120)) ? clean(x.email, 120).toLowerCase() : "";
    items.push({
      place_id: `gs_${crypto.createHash("md5").update(`${name.toLowerCase()}|${address.toLowerCase()}`).digest("hex").slice(0, 20)}`,
      name, category: clean(x.category, 80) || category, industry: detectIndustry(`${category} ${x.category || ""}`) || "general",
      address, area: clean(x.area, 120), phone, website, maps_url: "", rating: null, reviews: null,
      description: clean(x.description, 400), types: [], source, demo: false, email,
      source_url: sourceUrl, evidence: evidence.slice(0, 8),
    });
    if (items.length >= n) break;
  }
  return items;
}

/** Text query like "jewellery shops in Nizamabad, Telangana, India". */
export async function geminiSearch(textQuery: string, category: string, limit: number): Promise<FoundBusiness[]> {
  const key = `g|${textQuery}|${limit}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < TTL) return hit.items;

  const status = await aiStatus();
  if (status.state !== "ready") throw new AiUnavailableError(`Discovery needs the AI: ${status.message}`);
  if (!geminiProvider.configured()) throw new AiUnavailableError("Google Search discovery needs GEMINI_API_KEY.");

  const n = Math.max(1, Math.min(20, limit));
  let r: Awaited<ReturnType<typeof geminiGroundedSearch>>;
  try {
    r = await geminiGroundedSearch(promptFor(textQuery, n, "Google Search"), { system: SYSTEM });
  } catch (e) {
    // A 429 without a retry delay means Google Search grounding isn't in this key's quota at all.
    if (e instanceof AiBusyError && !e.retryAfterSec && /quota/i.test(e.message)) throw new AiUnavailableError(GROUNDING_QUOTA);
    throw e;
  }
  await recordAiUsage(r.usage, "discovery.google_search", geminiProvider, r.model);
  const items = toBusinesses(r.text, r.sources.map((s) => s.uri), category, n, "gemini_search");
  cache.set(key, { at: Date.now(), items });
  return items;
}

/**
 * Keeps a phone, email or website only if it appears in the raw search results the AI was given:
 * a detail the model wrote but no search result showed is treated as invented and dropped.
 */
export function groundedOnly(b: FoundBusiness, raw: string): FoundBusiness {
  const text = raw.toLowerCase();
  const digits = raw.replace(/\D/g, "");
  const phoneDigits = b.phone.replace(/\D/g, "");
  const phone = phoneDigits.length >= 10 && digits.includes(phoneDigits.slice(-10)) ? b.phone : "";
  const email = b.email && text.includes(b.email.toLowerCase()) ? b.email : "";
  let website = "";
  try { if (b.website && text.includes(new URL(b.website).hostname.replace(/^www\./, "").toLowerCase())) website = b.website; } catch { /* invalid URL: dropped */ }
  return { ...b, phone, email, website };
}

/** Free web search through Groq. Counts toward the daily AI request cap; costs $0. */
export async function groqSearch(textQuery: string, category: string, limit: number): Promise<FoundBusiness[]> {
  const key = `q|${textQuery}|${limit}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < TTL) return hit.items;

  if (!groqProvider.configured()) throw new AiUnavailableError("Free web search discovery needs GROQ_API_KEY.");
  if ((await aiRequestsToday()) >= dailyRequestCap()) throw new AiUnavailableError(`Today's AI request cap (${dailyRequestCap()}) is used up. Nothing was searched.`);

  const n = Math.max(1, Math.min(20, limit));
  const items: FoundBusiness[] = [];
  const tool = "web search (search several times with different wording: directories, maps listings, '<category> near <area>')";
  // Up to two rounds: the second asks only for businesses not found yet.
  for (let round = 0; round < 2 && items.length < Math.min(n, 12); round++) {
    const exclude = items.length ? `\nAlready found (do NOT repeat these): ${items.map((b) => b.name).join("; ")}.` : "";
    let r: Awaited<ReturnType<typeof groqWebSearch>>;
    try {
      r = await groqWebSearch(promptFor(textQuery, n - items.length, tool) + exclude, { system: SYSTEM });
    } catch (e) {
      if (items.length) break; // keep what the first round found
      if (e instanceof AiBusyError) throw new AiUnavailableError(`Groq's free web search is busy or its daily free limit is used up (${e.message}). Try again later.`);
      throw e;
    }
    await recordAiUsage(r.usage, "discovery.groq_search", groqProvider, r.model);
    const names = new Set(items.map((b) => b.name.toLowerCase()));
    const fresh = toBusinesses(r.text, r.sources.map((s) => s.uri), category, n, "groq_search").filter((b) => !names.has(b.name.toLowerCase())).map((b) => groundedOnly(b, r.raw));
    if (!fresh.length) break;
    items.push(...fresh.slice(0, n - items.length));
  }
  cache.set(key, { at: Date.now(), items });
  return items;
}

/** Claude web search. Paid, so it runs only while the monthly AI budget has money left. */
export async function claudeSearch(textQuery: string, category: string, limit: number): Promise<FoundBusiness[]> {
  const key = `c|${textQuery}|${limit}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < TTL) return hit.items;

  if (!anthropicProvider.configured()) throw new AiUnavailableError("Claude web search discovery needs ANTHROPIC_API_KEY.");
  const [budget, spent, today] = await Promise.all([aiBudgetUsd(), aiSpentThisMonth(), aiRequestsToday()]);
  if (budget <= 0) throw new AiUnavailableError("Claude web search is paid and the monthly AI budget is $0. The owner can set a budget in Settings. Nothing was searched or charged.");
  if (spent >= budget) throw new AiUnavailableError(`This month's AI budget ($${budget}) is used up, so Claude web search is paused. Nothing was searched or charged.`);
  if (today >= dailyRequestCap()) throw new AiUnavailableError(`Today's AI request cap (${dailyRequestCap()}) is used up. Nothing was searched.`);

  const n = Math.max(1, Math.min(20, limit));
  const r = await claudeWebSearch(promptFor(textQuery, n, "web search"), { system: SYSTEM, maxSearches: 5 });
  await recordAiUsage(r.usage, "discovery.claude_search", anthropicProvider, r.model);
  if (r.searches > 0) await recordCost("anthropic", "web_search", r.searches, r.searches * WEB_SEARCH_USD, { estimated: false, ref: "discovery.claude_search" });
  const items = toBusinesses(r.text, r.sources.map((s) => s.uri), category, n, "claude_search");
  cache.set(key, { at: Date.now(), items });
  return items;
}
