import { authed, body, HttpError } from "@/lib/api";
import { createJob, jobInput, listJobs, setJobStatus, TARGET_CATEGORIES } from "@/lib/discovery";
import { activeDiscoverySource, SOURCE_LABEL } from "@/lib/outreach/find";
import { wsOf } from "@/lib/workspace";

export const GET = authed(async ({ user }) => {
  const source = await activeDiscoverySource();
  return { jobs: await listJobs(wsOf(user)), categories: TARGET_CATEGORIES, live: source !== "demo", source, sourceLabel: SOURCE_LABEL[source] };
});

/** Create a discovery job; with start=true it begins immediately. Discovery never contacts anyone. */
export const POST = authed(async ({ req, user }) => {
  const b = await body(req);
  let input;
  try { input = jobInput(b); } catch (e) { throw new HttpError(400, e instanceof Error ? e.message : "Check the search settings"); }
  let job = await createJob(user.id, wsOf(user), input);
  if (b.start) job = await setJobStatus(job.id, "start", user.id, wsOf(user));
  return { job };
}, "discover");
