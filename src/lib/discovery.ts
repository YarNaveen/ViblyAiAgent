import crypto from "node:crypto";
import { all, audit, get, insert, now, parseJson, run, uid, update } from "./db";
import { aiSearchSource, discoverySource, enrich, googleMapsLink, searchPage, type Enrichment, type FoundBusiness } from "./outreach/find";

/**
 * AI Business Discovery Engine: saved search jobs (location + categories + filters) that run in
 * the background one results page at a time, so they can be paused, resumed or cancelled.
 * Discovery never contacts anyone: found businesses land in Vendors as "new".
 */

export type Filters = { website: "any" | "has" | "none"; social: "any" | "has" | "none"; minRating: number | null; minReviews: number | null; maxReviews: number | null };
export type JobStatus = "draft" | "running" | "paused" | "completed" | "failed" | "cancelled";
export type DiscoveryJob = {
  id: string; created_by: string; workspace?: string; name: string; country: string; state: string; city: string; categories: string; keywords: string; filters: string;
  per_category: number; status: JobStatus; cursor: string; found: number; added: number; skipped: number; filtered: number; error: string | null;
  created_at: string; started_at: string | null; finished_at: string | null; updated_at: string;
};
type Cursor = { cat: number; token?: string; taken: number };

export const DEFAULT_FILTERS: Filters = { website: "any", social: "any", minRating: null, minReviews: null, maxReviews: null };
export const TARGET_CATEGORIES = [
  "Restaurants", "Cafes", "Bakeries", "Fast food", "Jewellery shops", "Clothing stores", "Fashion boutiques",
  "Furniture stores", "Home interiors", "Beauty salons", "Spas", "Fitness centres", "Yoga studios",
  "Hospitals", "Clinics", "Dental clinics", "Real estate agencies", "Travel agencies", "Podcast & media studios",
  "Photo studios", "Retail stores", "Supermarkets", "Mobile & electronics shops", "Opticians", "Schools", "Colleges", "Institutes", "Coaching centres", "Tuition & training centres",
  "Preschools & play schools", "Music, dance & language schools", "Driving schools",
];

export const jobView = (j: DiscoveryJob) => ({
  ...j, categories: parseJson<string[]>(j.categories, []), filters: { ...DEFAULT_FILTERS, ...parseJson<Partial<Filters>>(j.filters, {}) }, cursor: parseJson<Cursor>(j.cursor, { cat: 0, taken: 0 }),
  location: [j.city, j.state, j.country].filter(Boolean).join(", "), live: discoverySource(),
});
const getJob = (id: string) => get<DiscoveryJob>("SELECT * FROM discovery_jobs WHERE id = ?", id);

export async function createJob(userId: string, workspace: string, input: { name?: string; country: string; state: string; city: string; categories: string[]; keywords: string; filters: Partial<Filters>; perCategory: number }) {
  const id = uid("dj_");
  const t = now();
  const where = [input.city, input.state, input.country].filter(Boolean).join(", ");
  await insert("discovery_jobs", {
    id, created_by: userId, workspace, name: input.name || `${input.categories.slice(0, 2).join(", ")}${input.categories.length > 2 ? ` +${input.categories.length - 2}` : ""} · ${where}`,
    country: input.country, state: input.state, city: input.city, categories: input.categories, keywords: input.keywords,
    filters: { ...DEFAULT_FILTERS, ...input.filters }, per_category: Math.max(1, Math.min(500, input.perCategory || 20)), status: "draft",
    cursor: { cat: 0, taken: 0 }, created_at: t, updated_at: t,
  });
  await audit("admin", "discovery.create", userId, id);
  return (await getJob(id))!;
}

export async function setJobStatus(id: string, action: "start" | "pause" | "resume" | "cancel", userId: string, workspace?: string) {
  const j = await getJob(id);
  if (!j || (workspace && (j.workspace || "main") !== workspace)) throw new Error("Search not found");
  const t = now();
  if ((action === "start" || action === "resume") && ["draft", "paused", "failed"].includes(j.status)) await update("discovery_jobs", id, { status: "running", error: null, started_at: j.started_at || t, updated_at: t });
  else if (action === "pause" && j.status === "running") await update("discovery_jobs", id, { status: "paused", updated_at: t });
  else if (action === "cancel" && !["completed", "cancelled"].includes(j.status)) await update("discovery_jobs", id, { status: "cancelled", finished_at: t, updated_at: t });
  else throw new Error(`Can't ${action} a ${j.status} search`);
  await audit("admin", `discovery.${action}`, userId, id);
  void kickDiscovery();
  return (await getJob(id))!;
}

export type JobInput = { name: string; country: string; state: string; city: string; categories: string[]; keywords: string; filters: Partial<Filters>; perCategory: number };

/** Checks and cleans the search settings sent by the Discovery form (create and edit). */
export function jobInput(b: Record<string, unknown>): JobInput {
  const s = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
  const categories = [...new Set((Array.isArray(b.categories) ? b.categories : []).map((c) => s(c, 60)).filter(Boolean))].slice(0, 15);
  const city = s(b.city, 80);
  const state = s(b.state, 80);
  if (!categories.length) throw new Error("Pick at least one business category");
  if (!city && !state) throw new Error("Enter a city or state");
  const f = (b.filters || {}) as Record<string, unknown>;
  const num = (v: unknown) => (v === "" || v == null || Number.isNaN(Number(v)) ? null : Number(v));
  return {
    name: s(b.name, 120), country: s(b.country, 80) || "India", state, city, categories, keywords: s(b.keywords, 120),
    perCategory: Number(b.perCategory) || 20,
    filters: {
      website: ["has", "none"].includes(String(f.website)) ? (f.website as Filters["website"]) : "any",
      social: ["has", "none"].includes(String(f.social)) ? (f.social as Filters["social"]) : "any",
      minRating: num(f.minRating), minReviews: num(f.minReviews), maxReviews: num(f.maxReviews),
    },
  };
}

/** Jobs whose search settings can still change (they haven't finished). The name can always change. */
export const EDITABLE: JobStatus[] = ["draft", "paused", "failed"];

/**
 * Edit a job. A finished or running job can only be renamed. A draft, paused or failed job can also
 * change its search; if the categories change, a paused job starts its search from the beginning
 * (businesses already in Vendors are skipped as duplicates).
 */
export async function editJob(id: string, workspace: string, userId: string, b: Record<string, unknown>) {
  const j = await getJob(id);
  if (!j || (j.workspace || "main") !== workspace) throw new Error("Search not found");
  const name = typeof b.name === "string" ? b.name.trim().slice(0, 120) : "";
  const t = now();
  if (!EDITABLE.includes(j.status) || b.nameOnly) {
    if (!name) throw new Error("Enter a name for this search");
    await update("discovery_jobs", id, { name, updated_at: t });
  } else {
    const x = jobInput(b);
    const same = JSON.stringify(parseJson<string[]>(j.categories, [])) === JSON.stringify(x.categories) && j.city === x.city && j.state === x.state && j.country === x.country && j.keywords === x.keywords;
    await update("discovery_jobs", id, {
      name: name || j.name, country: x.country, state: x.state, city: x.city, categories: x.categories, keywords: x.keywords,
      filters: { ...DEFAULT_FILTERS, ...x.filters }, per_category: Math.max(1, Math.min(500, x.perCategory)),
      ...(same ? {} : { cursor: { cat: 0, taken: 0 } }), error: null, updated_at: t,
    });
  }
  await audit("admin", "discovery.edit", userId, id);
  return (await getJob(id))!;
}

/** Delete a job (not while running). The businesses it found stay in Vendors. */
export async function deleteJob(id: string, workspace: string, userId: string) {
  const j = await getJob(id);
  if (!j || (j.workspace || "main") !== workspace) throw new Error("Search not found");
  if (j.status === "running") throw new Error("Pause or stop this search before deleting it");
  await run("UPDATE leads SET job_id = NULL WHERE job_id = ?", id);
  await run("DELETE FROM discovery_jobs WHERE id = ?", id);
  await audit("admin", "discovery.delete", userId, id, { name: j.name, added: j.added });
  return { ok: true };
}

/* --------------------------------- Runner --------------------------------- */

const g = globalThis as unknown as { __discoveryRunning?: boolean };

/** Starts the background loop if it is not already running. Safe to call often. */
export async function kickDiscovery() {
  if (g.__discoveryRunning) return;
  g.__discoveryRunning = true;
  if (!(await get("SELECT id FROM discovery_jobs WHERE status = 'running' LIMIT 1").catch(() => undefined))) { g.__discoveryRunning = false; return; }
  void (async () => {
    try {
      for (;;) {
        const job = await get<DiscoveryJob>("SELECT * FROM discovery_jobs WHERE status = 'running' ORDER BY started_at LIMIT 1");
        if (!job) break;
        await runUnit(job).catch(async (e) => { await update("discovery_jobs", job.id, { status: "failed", error: e instanceof Error ? e.message : String(e), updated_at: now() }); });
        await new Promise((r) => setTimeout(r, 800)); // gentle pacing between pages
      }
    } finally {
      g.__discoveryRunning = false;
    }
  })();
}

function passesBasic(b: FoundBusiness, f: Filters) {
  if (f.website === "has" && !b.website) return false;
  if (f.website === "none" && b.website) return false;
  if (f.minRating != null && (b.rating == null || b.rating < f.minRating)) return false;
  if (f.minReviews != null && (b.reviews == null || b.reviews < f.minReviews)) return false;
  if (f.maxReviews != null && b.reviews != null && b.reviews > f.maxReviews) return false;
  return true;
}

/** Processes one page of results for the job's current category. */
async function runUnit(job: DiscoveryJob) {
  const cats = parseJson<string[]>(job.categories, []);
  const f = { ...DEFAULT_FILTERS, ...parseJson<Partial<Filters>>(job.filters, {}) };
  const cur = parseJson<Cursor>(job.cursor, { cat: 0, taken: 0 });
  const t = now();
  if (cur.cat >= cats.length) {
    await update("discovery_jobs", job.id, { status: "completed", finished_at: t, updated_at: t });
    return;
  }
  const category = cats[cur.cat];
  const where = [job.city, job.state, job.country].filter(Boolean).join(", ");
  const textQuery = `${category}${job.keywords ? ` ${job.keywords}` : ""} in ${where}`;
  let counts = { found: 0, added: 0, skipped: 0, filtered: 0 };
  let next: Cursor;
  try {
    const page = await searchPage(textQuery, category, Math.min(20, job.per_category - cur.taken), cur.token);
    for (const b of page.items) {
      counts.found++;
      const ws = job.workspace || "main";
      if (await get("SELECT id FROM leads WHERE workspace = ? AND place_id = ?", ws, b.place_id)) { counts.skipped++; continue; }
      // The same business found by another source (map listing, web search, OpenStreetMap).
      if (await get("SELECT id FROM leads WHERE workspace = ? AND lower(name) = lower(?) AND city = ?", ws, b.name, job.city)) { counts.skipped++; continue; }
      if (!passesBasic(b, f)) { counts.filtered++; continue; }
      const e: Enrichment = await enrich(b).catch((): Enrichment => ({ email: "", phone: b.phone, socials: {}, gaps: [], score: 30, siteOk: false, confidence: aiSearchSource(b.source) && b.phone ? "search_only" : b.phone ? "listing" : "none", verifiedAt: null }));
      const hasSocial = Boolean(e.socials.instagram || e.socials.facebook || e.socials.youtube);
      if ((f.social === "has" && !hasSocial) || (f.social === "none" && hasSocial)) { counts.filtered++; continue; }
      await insertDiscoveredLead(b, e, job, category);
      counts.added++;
    }
    const taken = cur.taken + page.items.length;
    next = page.next && taken < job.per_category ? { cat: cur.cat, token: page.next, taken } : { cat: cur.cat + 1, taken: 0 };
  } catch (err) {
    await update("discovery_jobs", job.id, { status: "failed", error: err instanceof Error ? err.message : String(err), updated_at: now() });
    return;
  }
  // Re-read: the job may have been paused or cancelled while this page was processing.
  const latest = (await getJob(job.id))!;
  counts = { found: latest.found + counts.found, added: latest.added + counts.added, skipped: latest.skipped + counts.skipped, filtered: latest.filtered + counts.filtered };
  const done = next.cat >= cats.length;
  await update("discovery_jobs", job.id, {
    ...counts, cursor: next, updated_at: now(),
    ...(latest.status === "running" && done ? { status: "completed", finished_at: now() } : {}),
  });
}

async function insertDiscoveredLead(b: FoundBusiness, e: Enrichment, job: DiscoveryJob, category: string) {
  const t = now();
  const suppressed = Boolean(e.email && await get("SELECT email FROM outreach_suppressions WHERE email = ?", e.email.toLowerCase()));
  await insert("leads", {
    id: uid("ld_"), created_by: job.created_by, workspace: job.workspace || "main", job_id: job.id, search: `${category} · ${[job.city, job.state, job.country].filter(Boolean).join(", ")}`,
    place_id: b.place_id, name: b.name, category: b.category || category, industry: b.industry, address: b.address, area: b.area || job.city,
    country: job.country, state: job.state, city: job.city, phone: e.phone || b.phone, email: e.email, website: b.website, maps_url: b.maps_url.includes("google.com/maps") ? b.maps_url : googleMapsLink(b),
    rating: b.rating, reviews: b.reviews, description: b.description, socials: e.socials, gaps: e.gaps, score: e.score,
    status: suppressed ? "unsubscribed" : "new", token: crypto.randomBytes(16).toString("base64url"), demo: b.demo,
    source: b.source, source_ref: b.source_url || b.maps_url || b.place_id, discovered_at: t, created_at: t, updated_at: t,
    source_url: b.source_url || b.maps_url || "", contact_confidence: e.confidence, verified_at: e.verifiedAt,
  });
}

export async function listJobs(workspace: string) {
  void kickDiscovery(); // resumes running jobs after a server restart
  return (await all<DiscoveryJob>("SELECT * FROM discovery_jobs WHERE workspace = ? ORDER BY created_at DESC LIMIT 100", workspace)).map(jobView);
}
