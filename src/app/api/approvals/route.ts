import { authed } from "@/lib/api";
import { listApprovals } from "@/lib/approvals";

export const GET = authed(async ({ req }) => {
  const status = new URL(req.url).searchParams.get("status") || "pending";
  return { approvals: await listApprovals(["pending", "approved", "rejected", "done", "failed"].includes(status) ? status : "pending") };
});
