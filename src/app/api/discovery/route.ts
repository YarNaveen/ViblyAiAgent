import { authed, body, str, HttpError } from "@/lib/api";
import { createJob, listJobs, setJobStatus, TARGET_CATEGORIES, type Filters } from "@/lib/discovery";
import { env } from "@/lib/config";

export const GET = authed(() => ({ jobs: listJobs(), categories: TARGET_CATEGORIES, live: Boolean(env.placesKey) }));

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
  let job = createJob(user.id, { name: str(b.name, 120), country, state, city, categories, keywords: str(b.keywords, 120), filters, perCategory: Number(b.perCategory) || 20 });
  if (b.start) job = setJobStatus(job.id, "start", user.id);
  return { job };
});
