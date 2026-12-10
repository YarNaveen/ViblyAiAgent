import { authed } from "@/lib/api";
import { listApprovals } from "@/lib/approvals";
import { wsOf } from "@/lib/workspace";

export const GET = authed(async ({ req, user }) => {
  const status = new URL(req.url).searchParams.get("status") || "pending";
  return { approvals: await listApprovals(["pending", "approved", "rejected", "done", "failed"].includes(status) ? status : "pending", wsOf(user)) };
});
