import { detectIndustry } from "../playbooks";
import type { FoundBusiness } from "./find";

/**
 * Map listings from TomTom's Search API (POI search). Free: TomTom's developer plan has a monthly
 * allowance of free requests and needs no credit card. Key: TOMTOM_API_KEY (server only).
 * Each call returns up to 100 places; results are cached so paging through them costs nothing.
 */
const key = () => process.env.TOMTOM_API_KEY?.trim() || "";
export const tomtomConfigured = () => Boolean(key());

type Poi = {
  id: string;
  poi?: { name?: string; phone?: string; url?: string; categories?: string[] };
  address?: { freeformAddress?: string; municipalitySubdivision?: string; municipality?: string };
  position?: { lat: number; lon: number };
};

const cache = new Map<string, { at: number; items: FoundBusiness[]; total: number }>();
const TTL = 30 * 60_000;
const MAX = 300; // per search: three calls of 100

const site = (u?: string) => (!u ? "" : /^https?:\/\//i.test(u) ? u : `https://${u}`);

/** All places TomTom lists for this category inside the box (s,w,n,e), up to MAX. */
async function tomtomAll(query: string, category: string, bbox: string): Promise<{ items: FoundBusiness[]; total: number }> {
  const ck = `${query}|${bbox}`;
  const hit = cache.get(ck);
  if (hit && Date.now() - hit.at < TTL) return hit;
  const [s, w, n, e] = bbox.split(",").map(Number);
  const items: FoundBusiness[] = [];
  let total = 0;
  for (let ofs = 0; ofs < MAX; ofs += 100) {
    const params = new URLSearchParams({ key: key(), limit: "100", ofs: String(ofs), topLeft: `${n},${w}`, btmRight: `${s},${e}`, language: "en-GB" });
    const res = await fetch(`https://api.tomtom.com/search/2/poiSearch/${encodeURIComponent(query)}.json?${params}`, { signal: AbortSignal.timeout(20_000) });
    if (res.status === 403 || res.status === 401) throw new Error("TomTom rejected the key (check TOMTOM_API_KEY).");
    if (res.status === 429) throw new Error("TomTom's free request allowance is used up for now.");
    if (!res.ok) throw new Error(`TomTom search failed (${res.status}).`);
    const json = (await res.json()) as { summary?: { totalResults?: number }; results?: Poi[] };
    total = json.summary?.totalResults ?? 0;
    for (const r of json.results || []) {
      const name = r.poi?.name?.trim();
      if (!name) continue;
      const address = r.address?.freeformAddress || "";
      items.push({
        place_id: `tt_${r.id}`, name, category, industry: detectIndustry(`${category} ${(r.poi?.categories || []).join(" ")} ${name}`) || "general",
        address, area: r.address?.municipalitySubdivision || r.address?.municipality || "",
        phone: (r.poi?.phone || "").trim(), website: site(r.poi?.url), maps_url: "", rating: null, reviews: null,
        description: (r.poi?.categories || []).join(", "), types: r.poi?.categories || [], source: "tomtom", demo: false, email: "",
        source_url: r.position ? `https://www.openstreetmap.org/?mlat=${r.position.lat}&mlon=${r.position.lon}#map=19/${r.position.lat}/${r.position.lon}` : "",
      });
    }
    if ((json.results || []).length < 100 || ofs + 100 >= total) break;
  }
  const out = { items, total };
  cache.set(ck, { at: Date.now(), ...out });
  return out;
}

/**
 * The box around a place name ("Kondapur, Telangana, India") from TomTom's free geocoding, as
 * "s,w,n,e". Used before OpenStreetMap's lookup, which some hosting servers can't reach.
 */
export async function tomtomGeocode(place: string): Promise<{ bbox: string; label: string } | null> {
  if (!tomtomConfigured()) return null;
  const params = new URLSearchParams({ key: key(), limit: "1", language: "en-GB" });
  const res = await fetch(`https://api.tomtom.com/search/2/geocode/${encodeURIComponent(place)}.json?${params}`, { signal: AbortSignal.timeout(15_000) });
  if (!res.ok) return null;
  type Pt = { lat: number; lon: number };
  const json = (await res.json()) as { results?: { address?: { freeformAddress?: string }; boundingBox?: { topLeftPoint: Pt; btmRightPoint: Pt }; viewport?: { topLeftPoint: Pt; btmRightPoint: Pt } }[] };
  const r = json.results?.[0];
  const box = r?.boundingBox || r?.viewport;
  if (!box) return null;
  const s = Math.min(box.topLeftPoint.lat, box.btmRightPoint.lat), n = Math.max(box.topLeftPoint.lat, box.btmRightPoint.lat);
  const w = Math.min(box.topLeftPoint.lon, box.btmRightPoint.lon), e = Math.max(box.topLeftPoint.lon, box.btmRightPoint.lon);
  if (![s, n, w, e].every(Number.isFinite)) return null;
  return { bbox: `${s},${w},${n},${e}`, label: r?.address?.freeformAddress || place };
}

/** One page of TomTom places. `more` says whether further pages exist. */
export async function tomtomPage(query: string, category: string, bbox: string, offset: number, size: number) {
  const { items } = await tomtomAll(query, category, bbox);
  const page = items.slice(offset, offset + size);
  return { items: page, more: offset + size < items.length };
}
