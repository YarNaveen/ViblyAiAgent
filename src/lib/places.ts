/**
 * Place suggestions for the Discovery "City / area" box, from Photon (free OpenStreetMap search
 * made for search-as-you-type). Results are cached in memory and limited to the chosen country.
 */
export type Place = { name: string; kind: "city" | "area" | "district" | "state"; state: string; district: string; label: string };

const UA = "ViblyOutreach/0.2 (self-hosted business discovery; respects OSM usage policies)";
const PHOTON = (process.env.PHOTON_URL || "https://photon.komoot.io").replace(/\/$/, "");

/** Country name → ISO code and a box around it (so suggestions come from that country). */
const COUNTRIES: Record<string, { code: string; bbox?: string }> = {
  india: { code: "IN", bbox: "68.1,6.5,97.4,35.7" },
  "united states": { code: "US" }, usa: { code: "US" }, "united kingdom": { code: "GB" }, uk: { code: "GB" },
  "united arab emirates": { code: "AE" }, uae: { code: "AE" }, canada: { code: "CA" }, australia: { code: "AU" },
  singapore: { code: "SG" }, nepal: { code: "NP" }, "sri lanka": { code: "LK" }, bangladesh: { code: "BD" },
};

const g = globalThis as unknown as { __placeCache?: Map<string, { at: number; places: Place[] }>; __photonLast?: number };
const cache = (g.__placeCache ??= new Map());

type Feature = { properties: { name?: string; type?: string; state?: string; county?: string; city?: string; district?: string; countrycode?: string } };
const KIND: Record<string, Place["kind"]> = { city: "city", locality: "area", district: "area", county: "district", state: "state" };

export async function suggestPlaces(q: string, country = "India"): Promise<Place[]> {
  const query = q.trim().replace(/\s+/g, " ").slice(0, 80);
  if (query.length < 2) return [];
  const c = COUNTRIES[country.trim().toLowerCase()];
  const key = `${(c?.code || country).toLowerCase()}|${query.toLowerCase()}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < 24 * 3600_000) return hit.places;

  // Be polite to the free service: at most about 2 requests a second from this server.
  const wait = (g.__photonLast ?? 0) + 500 - Date.now();
  if (wait > 0) await new Promise((r) => setTimeout(r, wait));
  g.__photonLast = Date.now();

  const params = new URLSearchParams({ q: query, limit: "15", lang: "en" });
  for (const l of ["city", "locality", "district", "county", "state"]) params.append("layer", l);
  if (c?.bbox) params.set("bbox", c.bbox);
  const res = await fetch(`${PHOTON}/api/?${params}`, { headers: { "User-Agent": UA, Accept: "application/json" }, signal: AbortSignal.timeout(8000) });
  if (!res.ok) throw new Error(`Place search is busy (${res.status})`);
  const data = (await res.json()) as { features?: Feature[] };
  const seen = new Set<string>();
  const places: Place[] = [];
  for (const { properties: p } of data.features || []) {
    if (!p.name || (c && p.countrycode && p.countrycode !== c.code)) continue;
    if (/[^\p{Script=Latin}\d\s.,'()&-]/u.test(p.name)) continue; // skip names not written in English letters
    const kind = KIND[p.type || ""] || "area";
    const state = p.state || "";
    const district = (p.county || p.city || "").replace(/ mandal$/i, "");
    const k = `${p.name}|${state}`.toLowerCase();
    if (seen.has(k)) continue;
    seen.add(k);
    places.push({ name: p.name, kind, state, district, label: [kind === "state" ? "" : district !== p.name ? district : "", kind === "state" ? country : state].filter(Boolean).join(", ") });
    if (places.length >= 8) break;
  }
  // Names that start with what was typed come first; then cities before areas.
  const lq = query.toLowerCase();
  const order: Record<Place["kind"], number> = { city: 0, district: 1, area: 2, state: 3 };
  places.sort((a, b) => Number(!a.name.toLowerCase().startsWith(lq)) - Number(!b.name.toLowerCase().startsWith(lq)) || order[a.kind] - order[b.kind]);
  cache.set(key, { at: Date.now(), places });
  if (cache.size > 2000) cache.delete(cache.keys().next().value!);
  return places;
}
