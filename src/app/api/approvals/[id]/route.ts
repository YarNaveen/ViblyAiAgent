import { z } from "zod";
import { authed, param, parseBody } from "@/lib/api";
import { decideAndResume } from "@/lib/agent/runtime";
import { baseUrl } from "@/lib/outreach";

/** A person approves or rejects a pending request. Role checks happen again inside. */
export const POST = authed(async ({ req, params, user }) => {
  const b = await parseBody(req, z.object({ decision: z.enum(["approved", "rejected"]) }));
  return decideAndResume(user, param(params, "id"), b.decision, baseUrl(req));
}, "approve_send");
