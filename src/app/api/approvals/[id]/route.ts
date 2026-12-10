import { z } from "zod";
import { authed, param, parseBody, HttpError } from "@/lib/api";
import { approvalInWorkspace } from "@/lib/approvals";
import { wsOf } from "@/lib/workspace";
import { decideAndResume } from "@/lib/agent/runtime";
import { baseUrl } from "@/lib/outreach";

/** A person approves or rejects a pending request. Role checks happen again inside. */
export const POST = authed(async ({ req, params, user }) => {
  const b = await parseBody(req, z.object({ decision: z.enum(["approved", "rejected"]) }));
  if (!(await approvalInWorkspace(param(params, "id"), wsOf(user)))) throw new HttpError(404, "Not found");
  return decideAndResume(user, param(params, "id"), b.decision, baseUrl(req));
}, "approve_send");
