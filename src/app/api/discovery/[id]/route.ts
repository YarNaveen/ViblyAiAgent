import { authed, body, param, HttpError } from "@/lib/api";
import { setJobStatus, jobView, type DiscoveryJob } from "@/lib/discovery";
import { get } from "@/lib/db";
import { wsOf } from "@/lib/workspace";

export const GET = authed(async ({ params, user }) => {
  const j = await get<DiscoveryJob>("SELECT * FROM discovery_jobs WHERE id = ? AND workspace = ?", param(params, "id"), wsOf(user));
  if (!j) throw new HttpError(404, "Job not found");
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
    throw new HttpError(400, e instanceof Error ? e.message : "Couldn't update job");
  }
}, "discover");
