import crypto from "node:crypto";
import { env } from "../config";
import { detectIndustry } from "../playbooks";
import { readPage, safeUrl } from "../web";

/**
 * Lead discovery. Real mode uses the official Google Places API (New) Text Search; we never
 * scrape Google Maps or directories. Emails and social links are only taken from the
 * business's own public website (robots.txt respected). Demo mode returns clearly-labelled
 * sample businesses with .test emails so the pipeline can be tried without keys.
 */

export type FoundBusiness = {
  place_id: string; name: string; category: string; industry: string; address: string; area: string; phone: string;
  website: string; maps_url: string; rating: number | null; reviews: number | null; description: string; types: string[];
  source: "google_places" | "demo"; demo: boolean;
};
export type Enrichment = { email: string; socials: Record<string, string>; gaps: string[]; score: number; siteOk: boolean };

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

/** One page (≤20) of results. Returns the token for the next page, if any. */
export async function searchPage(textQuery: string, category: string, pageSize: number, pageToken?: string): Promise<{ items: FoundBusiness[]; next?: string }> {
  if (!env.placesKey) return { items: pageToken ? [] : demoBusinesses(category, textQuery, pageSize) };
  const res = await fetch("https://places.googleapis.com/v1/places:searchText", {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Goog-Api-Key": env.placesKey, "X-Goog-FieldMask": FIELDS },
    body: JSON.stringify({ textQuery, pageSize: Math.min(20, Math.max(1, pageSize)), ...(pageToken ? { pageToken } : {}) }),
  });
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
      if (!emails.length) {
        const contact = home.links.find((l) => /contact|reach|about/i.test(l));
        if (contact) emails = (await readPage(contact))?.emails || [];
      }
      const domain = new URL(home.url).hostname.replace(/^www\./, "");
      email = emails.find((e) => e.endsWith("@" + domain)) || emails[0] || "";
    }
  }
  const gaps: string[] = [];
  let score = 30;
  if (!b.website) { gaps.push("No website"); score += 25; } else if (!siteOk) { gaps.push("Website could not be read or looks thin"); score += 15; }
  const hasSocial = Boolean(socials.instagram || socials.facebook || socials.youtube);
  if (!hasSocial) { gaps.push("No social media linked on website"); score += 10; }
  if (b.reviews != null && b.reviews < 50) { gaps.push(`Only ${b.reviews} Google reviews`); score += 10; }
  if (b.rating != null && b.rating >= 4.2) score += 10; // good businesses with weak marketing convert best
  if (email) score += 10; else gaps.push("No public email (contact manually)");
  if (b.phone) score += 5;
  return { email, socials, gaps, score: Math.min(100, score), siteOk };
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
      phone: `+91 9${String(100000000 + (seed.readUInt32BE(0) % 899999999)).slice(0, 9)}`,
      website: i % 3 === 0 ? `https://${name.toLowerCase().replace(/[^a-z0-9]+/g, "")}.test` : "",
      maps_url: "", rating: Math.round((3.6 + (seed[1] % 14) / 10) * 10) / 10, reviews: 8 + (seed[2] % 300),
      description: "", types: [], source: "demo", demo: true,
    };
  });
}
