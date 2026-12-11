/**
 * Place suggestions for the Discovery "City / area" box: shared by the browser and the server.
 * Source: Photon (free OpenStreetMap search made for search-as-you-type). The browser calls it
 * directly (some hosting servers are blocked by it); a built-in list of major Indian cities is the
 * last fallback so well-known names always work.
 */
export type Place = { name: string; kind: "city" | "area" | "district" | "state"; state: string; district: string; label: string };

export const PHOTON = "https://photon.komoot.io";

/** Country name → ISO code and a box around it (so suggestions come from that country). */
const COUNTRIES: Record<string, { code: string; bbox?: string }> = {
  india: { code: "IN", bbox: "68.1,6.5,97.4,35.7" },
  "united states": { code: "US" }, usa: { code: "US" }, "united kingdom": { code: "GB" }, uk: { code: "GB" },
  "united arab emirates": { code: "AE" }, uae: { code: "AE" }, canada: { code: "CA" }, australia: { code: "AU" },
  singapore: { code: "SG" }, nepal: { code: "NP" }, "sri lanka": { code: "LK" }, bangladesh: { code: "BD" },
};
const countryOf = (country: string) => COUNTRIES[(country || "India").trim().toLowerCase()];

export const cleanQuery = (q: string) => q.trim().replace(/\s+/g, " ").slice(0, 80);

export function photonUrl(q: string, country = "India", base = PHOTON) {
  const params = new URLSearchParams({ q: cleanQuery(q), limit: "15", lang: "en" });
  for (const l of ["city", "locality", "district", "county", "state"]) params.append("layer", l);
  const c = countryOf(country);
  if (c?.bbox) params.set("bbox", c.bbox);
  return `${base.replace(/\/$/, "")}/api/?${params}`;
}

type Feature = { properties: { name?: string; type?: string; state?: string; county?: string; city?: string; countrycode?: string } };
const KIND: Record<string, Place["kind"]> = { city: "city", locality: "area", district: "area", county: "district", state: "state" };
const ORDER: Record<Place["kind"], number> = { city: 0, district: 1, area: 2, state: 3 };

function sortFor(q: string, places: Place[]) {
  const lq = q.toLowerCase();
  return places.sort((a, b) => Number(!a.name.toLowerCase().startsWith(lq)) - Number(!b.name.toLowerCase().startsWith(lq)) || ORDER[a.kind] - ORDER[b.kind]);
}

export function parsePhoton(data: { features?: Feature[] }, q: string, country = "India"): Place[] {
  const c = countryOf(country);
  const seen = new Set<string>();
  const places: Place[] = [];
  for (const { properties: p } of data.features || []) {
    if (!p.name || (c && p.countrycode && p.countrycode !== c.code)) continue;
    if (/[^\p{Script=Latin}\d\s.,'()&-]/u.test(p.name)) continue; // only names written in English letters
    const kind = KIND[p.type || ""] || "area";
    const state = p.state || "";
    const district = (p.county || p.city || "").replace(/ mandal$/i, "");
    const k = `${p.name}|${state}`.toLowerCase();
    if (seen.has(k)) continue;
    seen.add(k);
    places.push({ name: p.name, kind, state, district, label: [kind === "state" ? "" : district !== p.name ? district : "", kind === "state" ? country : state].filter(Boolean).join(", ") });
  }
  return sortFor(q, places).slice(0, 8);
}

/** Major Indian cities, used when the online search can't be reached. [city, state] */
const CITIES: [string, string][] = [
  ["Hyderabad", "Telangana"], ["Secunderabad", "Telangana"], ["Warangal", "Telangana"], ["Karimnagar", "Telangana"], ["Khammam", "Telangana"], ["Nizamabad", "Telangana"], ["Mahbubnagar", "Telangana"], ["Nalgonda", "Telangana"],
  ["Visakhapatnam", "Andhra Pradesh"], ["Vijayawada", "Andhra Pradesh"], ["Guntur", "Andhra Pradesh"], ["Nellore", "Andhra Pradesh"], ["Tirupati", "Andhra Pradesh"], ["Kurnool", "Andhra Pradesh"], ["Kakinada", "Andhra Pradesh"], ["Rajahmundry", "Andhra Pradesh"], ["Kadapa", "Andhra Pradesh"], ["Anantapur", "Andhra Pradesh"],
  ["Bengaluru", "Karnataka"], ["Mysuru", "Karnataka"], ["Mangaluru", "Karnataka"], ["Hubballi", "Karnataka"], ["Belagavi", "Karnataka"],
  ["Chennai", "Tamil Nadu"], ["Coimbatore", "Tamil Nadu"], ["Madurai", "Tamil Nadu"], ["Tiruchirappalli", "Tamil Nadu"], ["Salem", "Tamil Nadu"],
  ["Kochi", "Kerala"], ["Thiruvananthapuram", "Kerala"], ["Kozhikode", "Kerala"], ["Thrissur", "Kerala"],
  ["Mumbai", "Maharashtra"], ["Pune", "Maharashtra"], ["Nagpur", "Maharashtra"], ["Nashik", "Maharashtra"], ["Thane", "Maharashtra"], ["Aurangabad", "Maharashtra"], ["Navi Mumbai", "Maharashtra"],
  ["Delhi", "Delhi"], ["New Delhi", "Delhi"], ["Noida", "Uttar Pradesh"], ["Gurugram", "Haryana"], ["Faridabad", "Haryana"], ["Ghaziabad", "Uttar Pradesh"],
  ["Lucknow", "Uttar Pradesh"], ["Kanpur", "Uttar Pradesh"], ["Varanasi", "Uttar Pradesh"], ["Agra", "Uttar Pradesh"], ["Prayagraj", "Uttar Pradesh"],
  ["Kolkata", "West Bengal"], ["Howrah", "West Bengal"], ["Siliguri", "West Bengal"], ["Ahmedabad", "Gujarat"], ["Surat", "Gujarat"], ["Vadodara", "Gujarat"], ["Rajkot", "Gujarat"],
  ["Jaipur", "Rajasthan"], ["Jodhpur", "Rajasthan"], ["Udaipur", "Rajasthan"], ["Kota", "Rajasthan"], ["Bhopal", "Madhya Pradesh"], ["Indore", "Madhya Pradesh"], ["Gwalior", "Madhya Pradesh"], ["Jabalpur", "Madhya Pradesh"],
  ["Patna", "Bihar"], ["Ranchi", "Jharkhand"], ["Jamshedpur", "Jharkhand"], ["Bhubaneswar", "Odisha"], ["Cuttack", "Odisha"], ["Raipur", "Chhattisgarh"], ["Guwahati", "Assam"],
  ["Chandigarh", "Chandigarh"], ["Ludhiana", "Punjab"], ["Amritsar", "Punjab"], ["Dehradun", "Uttarakhand"], ["Shimla", "Himachal Pradesh"], ["Srinagar", "Jammu and Kashmir"], ["Jammu", "Jammu and Kashmir"], ["Panaji", "Goa"],
];

/** Built-in fallback: major Indian cities whose name starts with (or contains) what was typed. */
export function localPlaces(q: string, country = "India"): Place[] {
  if (countryOf(country)?.code !== "IN") return [];
  const lq = cleanQuery(q).toLowerCase();
  if (lq.length < 2) return [];
  const list = CITIES.filter(([n]) => n.toLowerCase().includes(lq)).map(([name, state]): Place => ({ name, kind: "city", state, district: "", label: state }));
  return sortFor(lq, list).slice(0, 8);
}
