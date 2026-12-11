import { tomtomGeocode } from "./tomtom";
import crypto from "node:crypto";
import { env } from "../config";
import { recordCost } from "../costs";
import { detectIndustry } from "../playbooks";
import { ai } from "./find-deps";
import { phoneKey, readPage, safeUrl } from "../web";

/**
 * Lead discovery from permitted sources only:
 *  - Google Places API (New) Text Search, when GOOGLE_PLACES_API_KEY is set (Google bills it).
 *  - OpenStreetMap (free, default without a Google key): Nominatim to find the area, Overpass to
 *    list businesses with matching tags. Data © OpenStreetMap contributors, ODbL; every lead keeps
 *    its OSM link as source. We follow the usage policies: identified User-Agent, ≤1 request/s.
 *  - Clearly-labelled sample businesses (DISCOVERY_SOURCE=demo, and in tests).
 * We never scrape Google Maps or directories. Emails and social links come only from the
 * business's own public website (robots.txt respected) or the public OSM listing itself.
 */

export type FoundBusiness = {
  place_id: string; name: string; category: string; industry: string; address: string; area: string; phone: string;
  website: string; maps_url: string; rating: number | null; reviews: number | null; description: string; types: string[];
  source: "google_places" | "osm" | "demo" | "gemini_search" | "claude_search" | "groq_search" | "tomtom"; demo: boolean; email?: string;
  /** Where the information came from (Google Search via Gemini), and the search pages Google cited. */
  source_url?: string; evidence?: string[];
};
/**
 * contact_confidence: "verified_on_site" = the business's own website shows the phone/email;
 * "listing" = from its official listing (Google Places / OpenStreetMap); "search_only" = only
 * from Google Search results via Gemini, not confirmed; "none" = no contact found.
 */
export type ContactConfidence = "verified_on_site" | "listing" | "search_only" | "none";
export type Enrichment = { email: string; phone: string; socials: Record<string, string>; gaps: string[]; score: number; siteOk: boolean; confidence: ContactConfidence; verifiedAt: string | null };

export type DiscoverySource = "google_places" | "osm" | "demo" | "gemini_search" | "claude_search" | "groq_search" | "free";
/** Is this a web search by an AI (its contacts are unverified until the business's own site shows them)? */
export const aiSearchSource = (s: string) => s === "gemini_search" || s === "claude_search" || s === "groq_search";
/**
 * Google Places if its key is set; else DISCOVERY_SOURCE if set; else Claude web search when Claude
 * is the chosen AI (AI_PROVIDER=anthropic); else free web search via Groq if Groq is set; else
 * OpenStreetMap. (Google Search via Gemini needs billing on the Google AI project, so it is used
 * only when DISCOVERY_SOURCE=gemini_search.)
 */
export function discoverySource(): DiscoverySource {
  if (env.placesKey) return "google_places";
  if (env.discoverySource === "demo") return "demo";
  if (env.discoverySource === "osm") return "osm";
  if (env.discoverySource === "gemini_search") return "gemini_search";
  if (env.discoverySource === "claude_search") return "claude_search";
  if (env.discoverySource === "groq_search") return "groq_search";
  if (env.discoverySource === "free") return "free";
  if (ai.chosenProvider() === "anthropic" && ai.claudeConfigured()) return "claude_search";
  return ai.groqConfigured() || ai.tomtomConfigured() ? "free" : "osm";
}
/** The source a search started now would really use (Claude without budget hands over to the free search). */
export async function activeDiscoverySource(): Promise<DiscoverySource> {
  const s = discoverySource();
  if (s === "claude_search" && !env.discoverySource && !(await ai.claudeBudgetOk())) return ai.groqConfigured() || ai.tomtomConfigured() ? "free" : "osm";
  return s;
}
export const SOURCE_LABEL: Record<DiscoverySource, string> = {
  google_places: "Google Places",
  osm: "OpenStreetMap (free)",
  demo: "Sample businesses",
  gemini_search: "Google Search via Gemini (free tier)",
  claude_search: "Web search via Claude (paid, from the AI budget)",
  groq_search: "Web search via Groq (free)",
  free: "Free: map listings + web search + OpenStreetMap",
};
/** A Google Maps search link for a business, so a person can check it on Google Maps (no API, no cost). */
export const googleMapsLink = (b: Pick<FoundBusiness, "name" | "address" | "area">) =>
  `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent([b.name, b.address || b.area].filter(Boolean).join(", "))}`;

/** One page (≤20) of results. Returns the token for the next page, if any. */
export async function searchPage(textQuery: string, category: string, pageSize: number, pageToken?: string): Promise<{ items: FoundBusiness[]; next?: string }> {
  const src = discoverySource();
  if (src === "demo") return { items: pageToken ? [] : demoBusinesses(category, textQuery, pageSize) };
  if (src === "osm") return osmPage(textQuery, category, pageSize, pageToken);
  if (src === "gemini_search") return { items: pageToken ? [] : await ai.geminiSearch(textQuery, category, pageSize) };
  const auto = !env.discoverySource;
  if (src === "claude_search") {
    // Chosen automatically (AI_PROVIDER=anthropic) but the AI budget is $0 or used up: use the free
    // web search meanwhile. Leads are labelled with the source that really found them.
    if (!auto || (await ai.claudeBudgetOk())) return { items: pageToken ? [] : await ai.claudeSearch(textQuery, category, pageSize) };
    return freeSearch(textQuery, category, pageSize, pageToken);
  }
  if (src === "free") return freeSearch(textQuery, category, pageSize, pageToken);
  if (src === "groq_search") return auto ? freeSearch(textQuery, category, pageSize, pageToken) : { items: pageToken ? [] : await ai.groqSearch(textQuery, category, pageSize) };
  return googlePage(textQuery, category, pageSize, pageToken);
}

/**
 * Free discovery, in stages so a job can list as many businesses as exist:
 *   1. TomTom map listings (TOMTOM_API_KEY, free plan): name, address, phone, website
 *   2. Groq web search (GROQ_API_KEY, free tier): contacts kept only if the search results show them
 *   3. OpenStreetMap: every shop mapped in the area
 * A stage that is not set up, busy or out of its free allowance is skipped. The job runner skips
 * businesses already in the pipeline (same name in the same city), so the stages don't duplicate.
 * Page tokens: "tt:<offset>", "web", "osm:<offset>" (a bare number is an older OpenStreetMap token).
 */
export async function freeSearch(textQuery: string, category: string, pageSize: number, pageToken?: string, foundBefore = Boolean(pageToken)): Promise<{ items: FoundBusiness[]; next?: string }> {
  const stage = pageToken || (ai.tomtomConfigured() ? "tt:0" : "web");
  const size = Math.min(20, Math.max(1, pageSize));
  if (stage.startsWith("tt:")) {
    const ofs = Number(stage.slice(3)) || 0;
    try {
      const place = textQuery.split(" in ").slice(1).join(" in ").trim() || textQuery;
      const what = textQuery.split(" in ")[0].trim() || category;
      const { bbox } = await geocode(place);
      const r = await ai.tomtomPage(what, category, bbox, ofs, size);
      if (r.items.length) return { items: r.items, next: r.more ? `tt:${ofs + size}` : "web" };
    } catch (e) {
      console.warn("[discovery] map listings unavailable, continuing:", e instanceof Error ? e.message : e);
    }
    return freeSearch(textQuery, category, pageSize, "web", foundBefore);
  }
  if (stage === "web") {
    if (ai.groqConfigured()) {
      try {
        const items = await ai.groqSearch(textQuery, category, size);
        if (items.length) return { items, next: "osm:0" };
      } catch (e) {
        console.warn("[discovery] free web search unavailable, continuing:", e instanceof Error ? e.message : e);
      }
    }
    return freeSearch(textQuery, category, pageSize, "osm:0", foundBefore);
  }
  const ofs = stage.startsWith("osm:") ? stage.slice(4) : stage;
  try {
    const p = await osmPage(textQuery, category, size, ofs === "0" ? undefined : ofs);
    return { items: p.items, next: p.next ? `osm:${p.next}` : undefined };
  } catch (e) {
    // Earlier stages already found businesses: finish quietly instead of failing the job.
    if (!foundBefore) throw e;
    console.warn("[discovery] OpenStreetMap unavailable, finishing with what was found:", e instanceof Error ? e.message : e);
    return { items: [] };
  }
}

/* --------------------------------- Google --------------------------------- */

const FIELDS = [
  "places.id", "places.displayName", "places.formattedAddress", "places.shortFormattedAddress", "places.nationalPhoneNumber",
  "places.internationalPhoneNumber", "places.websiteUri", "places.googleMapsUri", "places.rating", "places.userRatingCount",
  "places.primaryTypeDisplayName", "places.types", "places.businessStatus", "places.editorialSummary", "nextPageToken",
].join(",");

type Place = {
  id: string; displayName?: { text: string }; formattedAddress?: string; shortFormattedAddress?: string; nationalPhoneNumber?: string;
  internationalPhoneNumber?: string; websiteUri?: string; googleMapsUri?: string; rating?: number; userRatingCount?: number;
  primaryTypeDisplayName?: { text: string }; types?: string[]; businessStatus?: string; editorialSummary?: { text?: string };
};

async function googlePage(textQuery: string, category: string, pageSize: number, pageToken?: string) {
  const res = await fetch("https://places.googleapis.com/v1/places:searchText", {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Goog-Api-Key": env.placesKey, "X-Goog-FieldMask": FIELDS },
    body: JSON.stringify({ textQuery, pageSize: Math.min(20, Math.max(1, pageSize)), ...(pageToken ? { pageToken } : {}) }),
  });
  // Google bills Places requests to your Google Cloud account (monthly free usage applies); we record the count.
  await recordCost("google_places", "requests", 1, 0, { estimated: true, ref: "text_search" });
  const json = (await res.json().catch(() => ({}))) as { places?: Place[]; nextPageToken?: string; error?: { message?: string } };
  if (!res.ok) throw new Error(`Google Places: ${json.error?.message || res.status}`);
  const items: FoundBusiness[] = [];
  for (const p of json.places || []) {
    if (p.businessStatus && p.businessStatus !== "OPERATIONAL") continue;
    const name = p.displayName?.text || "";
    const cat = p.primaryTypeDisplayName?.text || category;
    items.push({
      place_id: p.id, name, category: cat, industry: detectIndustry(`${cat} ${name} ${category}`) || guessIndustry(category),
      address: p.formattedAddress || "", area: p.shortFormattedAddress || "", phone: p.internationalPhoneNumber || p.nationalPhoneNumber || "",
      website: p.websiteUri || "", maps_url: p.googleMapsUri || "", rating: p.rating ?? null, reviews: p.userRatingCount ?? null,
      description: p.editorialSummary?.text || "", types: p.types || [], source: "google_places", demo: false,
    });
  }
  return { items, next: json.nextPageToken };
}

/* ------------------------------ OpenStreetMap ----------------------------- */

const UA = "ViblyOutreach/0.2 (self-hosted business discovery; respects OSM usage policies)";

/** OSM tag filters for each category we target. Unknown categories fall back to a name search. */
const OSM_TAGS: [RegExp, string[]][] = [
  [/jewel/i, ['["shop"="jewelry"]']],
  [/restaurant|dhaba|biryani|food/i, ['["amenity"="restaurant"]', '["amenity"="fast_food"]']],
  [/cafe|coffee|tea/i, ['["amenity"="cafe"]']],
  [/bakery|cake|sweet/i, ['["shop"="bakery"]', '["shop"="confectionery"]', '["shop"="pastry"]']],
  [/cloth|fashion|boutique|saree|garment|tailor/i, ['["shop"="clothes"]', '["shop"="boutique"]', '["shop"="fashion"]', '["craft"="tailor"]']],
  [/salon|beauty|spa|parlou?r|hair/i, ['["shop"="beauty"]', '["shop"="hairdresser"]', '["leisure"="spa"]']],
  [/real ?estate|property|realty/i, ['["office"="estate_agent"]', '["shop"="estate_agent"]']],
  [/fitness|gym|yoga/i, ['["leisure"="fitness_centre"]', '["leisure"="sports_centre"]["sport"="fitness"]']],
  [/travel|tour/i, ['["shop"="travel_agency"]', '["office"="travel_agent"]']],
  [/dent/i, ['["amenity"="dentist"]', '["healthcare"="dentist"]']],
  [/hospital|clinic|doctor|medical/i, ['["amenity"="hospital"]', '["amenity"="clinic"]', '["healthcare"="clinic"]', '["amenity"="doctors"]']],
  [/mobile|phone|electronic/i, ['["shop"="mobile_phone"]', '["shop"="electronics"]']],
  [/interior|home decor/i, ['["shop"="interior_decoration"]', '["craft"="interior_decorator"]', '["office"="interior_design"]']],
  [/podcast|media|recording/i, ['["amenity"="studio"]', '["office"="media"]']],
  [/photo/i, ['["shop"="photo"]', '["craft"="photographer"]']],
  [/music|danc|language/i, ['["amenity"="music_school"]', '["amenity"="dancing_school"]', '["amenity"="language_school"]', '["leisure"="dance"]']],
  [/driving/i, ['["amenity"="driving_school"]']],
  [/preschool|play ?school|kindergarten|montessori/i, ['["amenity"="kindergarten"]', '["amenity"="childcare"]']],
  [/school/i, ['["amenity"="school"]']],
  [/college|university/i, ['["amenity"="college"]', '["amenity"="university"]']],
  [/coaching|tuition|tutor|institute|training/i, ['["amenity"="training"]', '["amenity"="prep_school"]', '["office"="educational_institution"]']],
  [/optic|spectacle/i, ['["shop"="optician"]']],
  [/furniture/i, ['["shop"="furniture"]']],
  [/retail|store|shop|supermarket|kirana/i, ['["shop"="supermarket"]', '["shop"="convenience"]', '["shop"="department_store"]', '["shop"="variety_store"]']],
];

type OsmEl = { type: "node" | "way" | "relation"; id: number; lat?: number; lon?: number; center?: { lat: number; lon: number }; tags?: Record<string, string> };
const g = globalThis as unknown as { __osmCache?: Map<string, { at: number; items: FoundBusiness[] }>; __osmLast?: number };
g.__osmCache ??= new Map();

/** Nominatim and Overpass ask for at most ~1 request per second. */
async function politeFetch(url: string, init?: RequestInit) {
  const wait = (g.__osmLast ?? 0) + 1100 - Date.now();
  if (wait > 0) await new Promise((r) => setTimeout(r, wait));
  g.__osmLast = Date.now();
  const res = await fetch(url, { ...init, headers: { "User-Agent": UA, Accept: "application/json", ...(init?.headers || {}) }, signal: AbortSignal.timeout(45000) });
  await recordCost("osm", "requests", 1, 0, { estimated: false, ref: new URL(url).hostname });
  return res;
}

const geoCache = new Map<string, { at: number; bbox: string; label: string }>();

/**
 * The search box for a place: TomTom's free geocoding first (works from any server), then
 * OpenStreetMap's. Results are remembered for a day.
 */
async function geocode(place: string) {
  const ck = place.trim().toLowerCase();
  const hit0 = geoCache.get(ck);
  if (hit0 && Date.now() - hit0.at < 24 * 3600_000) return { bbox: hit0.bbox, label: hit0.label };
  let found: { s: number; n: number; w: number; e: number; label: string } | null = null;
  const tt = await tomtomGeocode(place).catch(() => null);
  if (tt) {
    const [s, w, n, e] = tt.bbox.split(",").map(Number);
    found = { s, n, w, e, label: tt.label };
  } else {
    const res = await politeFetch(`${env.nominatimUrl}/search?${new URLSearchParams({ q: place, format: "jsonv2", limit: "1" })}`).catch(() => null);
    if (!res?.ok) throw new Error(`The free map service couldn't look up "${place}" right now. Please try again in a few minutes.`);
    const [hit] = (await res.json()) as { boundingbox?: string[]; display_name?: string }[];
    if (!hit?.boundingbox) throw new Error(`The map doesn't know the place "${place}". Pick a place from the suggestions, or try a nearby city.`);
    const [s, n, w, e] = hit.boundingbox.map(Number);
    found = { s, n, w, e, label: hit.display_name || place };
  }
  let { s, n, w, e } = found;
  // Very large areas (a whole state or country) would return too much: focus on the centre.
  const maxSpan = 0.6;
  if (n - s > maxSpan) { const c = (n + s) / 2; s = c - maxSpan / 2; n = c + maxSpan / 2; }
  if (e - w > maxSpan) { const c = (e + w) / 2; w = c - maxSpan / 2; e = c + maxSpan / 2; }
  const out = { bbox: `${s},${w},${n},${e}`, label: found.label };
  geoCache.set(ck, { at: Date.now(), ...out });
  return out;
}

function osmFilters(category: string) {
  const hit = OSM_TAGS.find(([re]) => re.test(category));
  if (hit) return hit[1].map((t) => `${t}["name"]`);
  const word = category.replace(/s$/i, "").replace(/[^\p{L}\p{N} ]/gu, "").trim();
  return word ? [`["name"~"${word}",i]["shop"]`, `["name"~"${word}",i]["amenity"]`, `["name"~"${word}",i]["office"]`] : [];
}

const osmAddress = (t: Record<string, string>) =>
  [t["addr:housenumber"], t["addr:street"], t["addr:suburb"] || t["addr:neighbourhood"], t["addr:city"] || t["addr:town"] || t["addr:village"], t["addr:postcode"]].filter(Boolean).join(", ");

async function osmSearch(textQuery: string, category: string): Promise<FoundBusiness[]> {
  const key = textQuery.toLowerCase();
  const cached = g.__osmCache!.get(key);
  if (cached && Date.now() - cached.at < 15 * 60_000) return cached.items;
  const place = textQuery.split(" in ").slice(1).join(" in ").trim() || textQuery;
  const filters = osmFilters(category);
  if (!filters.length) return [];
  const { bbox } = await geocode(place);
  const q = `[out:json][timeout:40];(${filters.map((f) => `nwr${f}(${bbox});`).join("")});out center tags 1000;`;
  // The public Overpass servers are often busy: try the configured one, then free mirrors.
  const servers = [...new Set([env.overpassUrl, "https://overpass.kumi.systems/api/interpreter", "https://overpass.private.coffee/api/interpreter"])];
  let res: Response | null = null;
  for (const url of servers) {
    res = await politeFetch(url, { method: "POST", body: new URLSearchParams({ data: q }), headers: { "Content-Type": "application/x-www-form-urlencoded" } }).catch(() => null);
    if (res?.ok) break;
  }
  if (!res?.ok) throw new Error(`OpenStreetMap search is busy (${res?.status ?? "no answer"}). Try again in a minute.`);
  const json = (await res.json()) as { elements?: OsmEl[] };
  const area = place.split(",")[0].trim();
  const items: FoundBusiness[] = [];
  for (const el of json.elements || []) {
    const t = el.tags || {};
    if (!t.name || t.disused || t["disused:shop"] || t.opening_hours === "closed") continue;
    const cat = category;
    const website = t.website || t["contact:website"] || t.url || "";
    items.push({
      place_id: `osm_${el.type}_${el.id}`, name: t.name, category: cat,
      industry: detectIndustry(`${cat} ${t.name} ${t.shop || t.amenity || ""}`) || guessIndustry(cat),
      address: osmAddress(t) || area, area: t["addr:suburb"] || t["addr:neighbourhood"] || t["addr:city"] || area,
      phone: (t.phone || t["contact:phone"] || t["contact:mobile"] || "").split(";")[0].trim(),
      website: /^https?:\/\//i.test(website) ? website : website ? `https://${website}` : "",
      maps_url: `https://www.openstreetmap.org/${el.type}/${el.id}`, rating: null, reviews: null,
      description: t.description || "", types: [t.shop, t.amenity, t.office, t.leisure].filter(Boolean) as string[],
      source: "osm", demo: false, email: (t.email || t["contact:email"] || "").split(";")[0].trim().toLowerCase(),
    });
  }
  // Stable order: businesses with a website/phone first (more to work with), then by name.
  items.sort((a, b) => Number(Boolean(b.website)) + Number(Boolean(b.phone)) - Number(Boolean(a.website)) - Number(Boolean(a.phone)) || a.name.localeCompare(b.name));
  g.__osmCache!.set(key, { at: Date.now(), items });
  return items;
}

async function osmPage(textQuery: string, category: string, pageSize: number, pageToken?: string) {
  const all = await osmSearch(textQuery, category);
  const start = Number(pageToken || 0) || 0;
  const size = Math.min(20, Math.max(1, pageSize));
  const items = all.slice(start, start + size);
  return { items, next: start + size < all.length ? String(start + size) : undefined };
}

/** Simple one-shot search used by the quick search box. */
export async function findBusinesses(query: string, location: string, limit: number): Promise<FoundBusiness[]> {
  limit = Math.max(1, Math.min(60, limit));
  const out: FoundBusiness[] = [];
  let token: string | undefined;
  do {
    const page = await searchPage(`${query} in ${location}`, query, Math.min(20, limit - out.length), token);
    out.push(...page.items.map((b) => ({ ...b, area: b.area || location })));
    token = page.next;
  } while (token && out.length < limit);
  return out.slice(0, limit);
}

/* ------------------------------- Enrichment ------------------------------- */

/** Light check of the business's own homepage (and contact page if needed) for email and socials. */
export async function enrich(b: FoundBusiness): Promise<Enrichment> {
  let socials: Record<string, string> = {};
  let email = "";
  let siteOk = false;
  let sitePhones: string[] = [];
  let siteEmails: string[] = [];
  if (b.demo) {
    email = `hello@${b.name.toLowerCase().replace(/[^a-z0-9]+/g, "")}.test`;
    siteOk = Boolean(b.website);
    if (b.website && b.name.length % 2) socials = { instagram: `https://instagram.com/${b.name.toLowerCase().replace(/[^a-z0-9]+/g, "")}` };
  } else if (b.website && safeUrl(b.website)) {
    const home = await readPage(b.website);
    if (home) {
      siteOk = home.text.length > 200;
      socials = home.socials;
      let emails = home.emails;
      sitePhones = home.phones;
      const contact = home.links.find((l) => /contact|reach|about/i.test(l));
      if (contact && (!emails.length || (b.phone && !sitePhones.length))) {
        const page = await readPage(contact);
        if (!emails.length) emails = page?.emails || [];
        sitePhones = [...sitePhones, ...(page?.phones || [])];
      }
      siteEmails = emails;
      const domain = new URL(home.url).hostname.replace(/^www\./, "");
      email = emails.find((e) => e.endsWith("@" + domain)) || emails[0] || "";
    }
  }
  // Contact confidence: did the business's own website confirm what the listing or search said?
  const phoneOnSite = Boolean(b.phone) && sitePhones.some((p) => phoneKey(p) === phoneKey(b.phone));
  let phone = b.phone;
  if (!phone && sitePhones.length && aiSearchSource(b.source)) phone = sitePhones[0];
  const searchEmailOnSite = Boolean(b.email) && siteEmails.includes(String(b.email).toLowerCase());
  // The business published this address on its public listing (OpenStreetMap) or it was in search results.
  if (!email && b.email && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(b.email)) email = b.email;
  const emailFromSite = Boolean(email) && siteEmails.includes(email);
  let confidence: ContactConfidence = "none";
  if (b.demo) confidence = "none";
  else if (emailFromSite || phoneOnSite || searchEmailOnSite || (phone && phone !== b.phone)) confidence = "verified_on_site";
  else if (aiSearchSource(b.source) && (email || phone)) confidence = "search_only";
  else if (email || phone) confidence = "listing";
  const gaps: string[] = [];
  let score = 30;
  if (!b.website) { gaps.push("No website"); score += 25; } else if (!siteOk) { gaps.push("Website could not be read or looks thin"); score += 15; }
  const hasSocial = Boolean(socials.instagram || socials.facebook || socials.youtube);
  if (!hasSocial) { gaps.push("No social media linked on website"); score += 10; }
  if (b.reviews != null && b.reviews < 50) { gaps.push(`Only ${b.reviews} Google reviews`); score += 10; }
  if (b.rating != null && b.rating >= 4.2) score += 10; // good businesses with weak marketing convert best
  if (email) score += 10; else gaps.push("No public email (contact manually)");
  if (phone) score += 5;
  if (confidence === "search_only") gaps.push("Contact details come only from search results: not yet confirmed on the business's own website");
  return { email, phone, socials, gaps, score: Math.min(100, score), siteOk, confidence, verifiedAt: confidence === "verified_on_site" ? new Date().toISOString() : null };
}

/* ---------------------------------- Demo ---------------------------------- */

const DEMO_NAMES: Record<string, string[]> = {
  restaurant: ["Spice Route Kitchen", "Annapurna Tiffins", "Biryani Junction", "Cafe Monsoon", "Andhra Ruchulu", "The Dosa House", "Tandoor Tales", "Green Leaf Veg"],
  jewellery: ["Sri Lakshmi Jewellers", "Kalyan Gold Palace", "Rajeshwari Pearls", "Navratna Jewels", "Swarna Mahal", "Heritage Gold House"],
  salon: ["Glow Beauty Studio", "Mirror Unisex Salon", "Bliss Spa & Salon", "Naturals Hair Lounge", "Rose Bridal Studio"],
  gym: ["Iron Core Fitness", "FitZone Gym", "Pulse CrossFit", "Power House Gym"],
  fashion: ["Kanchi Silks", "Trendz Boutique", "Ethnic Threads", "Urban Closet"],
  real_estate: ["Skyline Homes", "Green Acres Realty", "Metro Nest Properties"],
  general: ["City Mobiles", "Sai Opticals", "Bright Smile Dental", "Quick Print Hub", "Royal Furniture", "Sunrise Bakery", "Wanderlust Travels"],
};

export function guessIndustry(q: string) {
  return detectIndustry(q) || (/salon|spa|beauty/i.test(q) ? "salon" : /gym|fitness/i.test(q) ? "gym" : /boutique|saree|cloth|fashion/i.test(q) ? "fashion" : /real ?estate|property|realty/i.test(q) ? "real_estate" : "general");
}

function demoBusinesses(category: string, textQuery: string, limit: number): FoundBusiness[] {
  const industry = guessIndustry(category);
  const names = DEMO_NAMES[industry] || DEMO_NAMES.general;
  const location = textQuery.split(" in ").slice(1).join(" in ") || "your city";
  const area = location.split(",")[0].trim();
  return names.slice(0, Math.min(limit, names.length)).map((name, i) => {
    const seed = crypto.createHash("md5").update(`${name}${location}`).digest();
    return {
      place_id: `demo_${crypto.createHash("md5").update(`${name}|${location}`).digest("hex").slice(0, 16)}`,
      name: `${name} (sample)`, category, industry, address: `${10 + seed[0]}, Main Road, ${location}`, area,
      // Sample data only: no phone number is invented for sample businesses.
      phone: "",
      website: i % 3 === 0 ? `https://${name.toLowerCase().replace(/[^a-z0-9]+/g, "")}.test` : "",
      maps_url: "", rating: Math.round((3.6 + (seed[1] % 14) / 10) * 10) / 10, reviews: 8 + (seed[2] % 300),
      description: "", types: [], source: "demo", demo: true,
    };
  });
}
