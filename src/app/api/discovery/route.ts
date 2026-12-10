import { authed, body, str, HttpError } from "@/lib/api";
import { createJob, listJobs, setJobStatus, TARGET_CATEGORIES, type Filters } from "@/lib/discovery";
import { activeDiscoverySource, SOURCE_LABEL } from "@/lib/outreach/find";
import { wsOf } from "@/lib/workspace";

export const GET = authed(async ({ user }) => {
  const source = await activeDiscoverySource();
  return { jobs: await listJobs(wsOf(user)), categories: TARGET_CATEGORIES, live: source !== "demo", source, sourceLabel: SOURCE_LABEL[source] };
});

/** Create a discovery job; with start=true it begins immediately. Discovery never contacts anyone. */
export const POST = authed(async ({ req, user }) => {
  const b = await body(req);
  const categories = (Array.isArray(b.categories) ? b.categories : []).map((c) => str(c, 60)).filter(Boolean).slice(0, 15);
  const city = str(b.city, 80);
  const state = str(b.state, 80);
  const country = str(b.country, 80) || "India";
  if (!categories.length) throw new HttpError(400, "Pick at least one business category");
  if (!city && !state) throw new HttpError(400, "Enter a city or state");
  const f = (b.filters || {}) as Record<string, unknown>;
  const num = (v: unknown) => (v === "" || v == null || Number.isNaN(Number(v)) ? null : Number(v));
  const filters: Partial<Filters> = {
    website: ["has", "none"].includes(String(f.website)) ? (f.website as Filters["website"]) : "any",
    social: ["has", "none"].includes(String(f.social)) ? (f.social as Filters["social"]) : "any",
    minRating: num(f.minRating), minReviews: num(f.minReviews), maxReviews: num(f.maxReviews),
  };
  let job = await createJob(user.id, wsOf(user), { name: str(b.name, 120), country, state, city, categories, keywords: str(b.keywords, 120), filters, perCategory: Number(b.perCategory) || 20 });
  if (b.start) job = await setJobStatus(job.id, "start", user.id, wsOf(user));
  return { job };
}, "discover");
