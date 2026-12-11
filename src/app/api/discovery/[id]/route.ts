import { authed, body, param, HttpError } from "@/lib/api";
import { deleteJob, editJob, setJobStatus, jobView, type DiscoveryJob } from "@/lib/discovery";
import { get } from "@/lib/db";
import { wsOf } from "@/lib/workspace";

export const GET = authed(async ({ params, user }) => {
  const j = await get<DiscoveryJob>("SELECT * FROM discovery_jobs WHERE id = ? AND workspace = ?", param(params, "id"), wsOf(user));
  if (!j) throw new HttpError(404, "Search not found");
  return { job: jobView(j) };
});

/** action: start | pause | resume | cancel */
export const POST = authed(async ({ params, req, user }) => {
  const b = await body(req);
  const action = String(b.action);
  if (!["start", "pause", "resume", "cancel"].includes(action)) throw new HttpError(400, "Unknown action");
  try {
    return { job: jobView((await setJobStatus(param(params, "id"), action as "start", user.id, wsOf(user))) as DiscoveryJob) };
  } catch (e) {
    throw new HttpError(400, e instanceof Error ? e.message : "Couldn't update this search");
  }
}, "discover");

/** Edit a job: rename it, or change its search while it is a draft, paused or failed. */
export const PATCH = authed(async ({ params, req, user }) => {
  const b = await body(req);
  try {
    return { job: jobView(await editJob(param(params, "id"), wsOf(user), user.id, b)) };
  } catch (e) {
    throw new HttpError(400, e instanceof Error ? e.message : "Couldn't edit this search");
  }
}, "discover");

/** Delete a job. The businesses it found stay in Vendors. */
export const DELETE = authed(async ({ params, user }) => {
  try {
    return await deleteJob(param(params, "id"), wsOf(user), user.id);
  } catch (e) {
    throw new HttpError(400, e instanceof Error ? e.message : "Couldn't delete this search");
  }
}, "discover");
