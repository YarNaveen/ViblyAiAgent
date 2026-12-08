import crypto from "node:crypto";
import { AiBusyError, aiStatus, recordAiUsage, AiUnavailableError } from "../ai";
import { geminiGroundedSearch, geminiProvider } from "../ai/gemini";
import { detectIndustry } from "../playbooks";
import { safeUrl } from "../web";
import type { FoundBusiness } from "./find";

/**
 * Business discovery with Gemini + Google Search grounding (free tier).
 *
 * Gemini searches Google for real, operating local businesses and returns what the search
 * results show. Everything it returns is treated as UNVERIFIED until our own crawler confirms it
 * on the business's official website (see `enrich` in ./find): a phone number or email that the
 * site itself shows is marked "verified on site"; anything else keeps the label "search only".
 * Nothing here contacts anyone. Each lead keeps the source URL the information came from.
 */
type Raw = { name?: string; category?: string; address?: string; area?: string; phone?: string; website?: string; email?: string; source_url?: string; description?: string };

export const GROUNDING_QUOTA = "Google Search grounding is not available on this Gemini key's free quota (Google answered: exceeded your current quota). To use it, enable billing on the Google AI Studio project; or add GOOGLE_PLACES_API_KEY, or set DISCOVERY_SOURCE=osm. Nothing was searched or charged.";

const cache = new Map<string, { at: number; items: FoundBusiness[] }>();
const TTL = 30 * 60_000;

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

/** Text query like "jewellery shops in Nizamabad, Telangana, India". */
export async function geminiSearch(textQuery: string, category: string, limit: number): Promise<FoundBusiness[]> {
  const key = `${textQuery}|${limit}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < TTL) return hit.items;

  const status = await aiStatus();
  if (status.state !== "ready") throw new AiUnavailableError(`Discovery needs the AI: ${status.message}`);
  if (!geminiProvider.configured()) throw new AiUnavailableError("Google Search discovery needs GEMINI_API_KEY.");

  const n = Math.max(1, Math.min(20, limit));
  const prompt = `Use Google Search to find up to ${n} real, currently operating local businesses for: "${textQuery}".
Only include businesses that the search results show actually exist at that location. Prefer small and medium local businesses over large national chains.
Return ONLY a JSON array (no prose), each item:
{"name": "...", "category": "...", "address": "full street address", "area": "locality or neighbourhood", "phone": "public business phone as shown, or empty", "website": "official website URL, or empty", "email": "public business email as shown, or empty", "source_url": "the web page where you found this business", "description": "one short sentence on what they sell"}
Rules: copy contact details exactly as published; never guess or construct a phone number, email or website. Leave a field empty when the search results don't show it. Do not include social-media pages as the website.`;
  let r: Awaited<ReturnType<typeof geminiGroundedSearch>>;
  try {
    r = await geminiGroundedSearch(prompt, { system: "You are a careful business researcher for an Indian marketing agency. You report only what your search results show." });
  } catch (e) {
    // A 429 without a retry delay means Google Search grounding isn't in this key's quota at all.
    if (e instanceof AiBusyError && !e.retryAfterSec && /quota/i.test(e.message)) throw new AiUnavailableError(GROUNDING_QUOTA);
    throw e;
  }
  await recordAiUsage(r.usage, "discovery.google_search", geminiProvider, r.model);

  const evidence = r.sources.map((s) => s.uri);
  const seen = new Set<string>();
  const items: FoundBusiness[] = [];
  for (const x of parseArray(r.text)) {
    const name = clean(x.name, 160);
    if (!name || seen.has(name.toLowerCase())) continue;
    seen.add(name.toLowerCase());
    const address = clean(x.address);
    const website = safeUrl(clean(x.website, 400)) && !/facebook\.com|instagram\.com|justdial|indiamart|sulekha|google\./i.test(String(x.website)) ? clean(x.website, 400) : "";
    const sourceUrl = safeUrl(clean(x.source_url, 600)) ? clean(x.source_url, 600) : evidence[0] || "";
    const phone = plausiblePhone(clean(x.phone, 40)) ? clean(x.phone, 40) : "";
    const email = plausibleEmail(clean(x.email, 120)) ? clean(x.email, 120).toLowerCase() : "";
    items.push({
      place_id: `gs_${crypto.createHash("md5").update(`${name.toLowerCase()}|${address.toLowerCase()}`).digest("hex").slice(0, 20)}`,
      name, category: clean(x.category, 80) || category, industry: detectIndustry(`${category} ${x.category || ""}`) || "general",
      address, area: clean(x.area, 120), phone, website, maps_url: "", rating: null, reviews: null,
      description: clean(x.description, 400), types: [], source: "gemini_search", demo: false, email,
      source_url: sourceUrl, evidence: evidence.slice(0, 8),
    });
    if (items.length >= n) break;
  }
  cache.set(key, { at: Date.now(), items });
  return items;
}
