import { cleanQuery, localPlaces, parsePhoton, photonUrl, PHOTON, type Place } from "./places-core";

export type { Place };

const UA = "ViblyOutreach/0.2 (self-hosted business discovery; respects OSM usage policies)";
const g = globalThis as unknown as { __placeCache?: Map<string, { at: number; places: Place[] }>; __photonLast?: number };
const cache = (g.__placeCache ??= new Map());

/** Server-side suggestions (used when the browser can't reach the place search itself). */
export async function suggestPlaces(q: string, country = "India", state = ""): Promise<Place[]> {
  const query = cleanQuery(q);
  if (query.length < 2) return [];
  const key = `${country.toLowerCase()}|${state.toLowerCase()}|${query.toLowerCase()}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < 24 * 3600_000) return hit.places;
  const wait = (g.__photonLast ?? 0) + 500 - Date.now();
  if (wait > 0) await new Promise((r) => setTimeout(r, wait));
  g.__photonLast = Date.now();
  let places: Place[];
  try {
    const res = await fetch(photonUrl(query, country, process.env.PHOTON_URL || PHOTON), { headers: { "User-Agent": UA, Accept: "application/json" }, signal: AbortSignal.timeout(8000) });
    if (!res.ok) throw new Error(`Place search is busy (${res.status})`);
    places = parsePhoton(await res.json(), query, country, state);
  } catch (e) {
    const local = localPlaces(query, country, state);
    if (local.length) return local;
    throw e;
  }
  cache.set(key, { at: Date.now(), places });
  if (cache.size > 2000) cache.delete(cache.keys().next().value!);
  return places;
}
