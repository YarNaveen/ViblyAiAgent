import { all, audit, get, insert, now, parseJson, run, uid } from "./db";

/**
 * Approval queue: anything with an outside effect or a cost that the AI wants to do waits here
 * until a person with the right role approves or rejects it. The AI can never approve its own
 * requests: decisions only come from the approvals API (a signed-in person).
 */
export type Approval = {
  id: string; kind: string; title: string; payload: string; status: "pending" | "approved" | "rejected" | "done" | "failed";
  requested_by: string; run_id: string | null; decided_by: string | null; decided_at: string | null; result: string | null; created_at: string;
};

export async function requestApproval(a: { kind: string; title: string; payload: unknown; requestedBy: string; runId?: string | null }) {
  const id = uid("ap_");
  await insert("approvals", { id, kind: a.kind, title: a.title.slice(0, 300), payload: a.payload ?? {}, status: "pending", requested_by: a.requestedBy, run_id: a.runId ?? null, created_at: now() });
  await audit("agent", "approval.requested", a.requestedBy, id, { kind: a.kind, title: a.title });
  return id;
}

export const getApproval = (id: string) => get<Approval>("SELECT * FROM approvals WHERE id = ?", id);
export const approvalView = (a: Approval) => ({ ...a, payload: parseJson<Record<string, unknown>>(a.payload, {}), result: parseJson<unknown>(a.result, null) });
/** Requests made by people in this workspace only. */
export const listApprovals = async (status = "pending", workspace = "main") =>
  (await all<Approval>("SELECT a.* FROM approvals a JOIN users u ON u.id = a.requested_by WHERE a.status = ? AND u.workspace = ? ORDER BY a.created_at DESC LIMIT 100", status, workspace)).map(approvalView);
export const approvalInWorkspace = async (id: string, workspace: string) =>
  Boolean(await get("SELECT a.id FROM approvals a JOIN users u ON u.id = a.requested_by WHERE a.id = ? AND u.workspace = ?", id, workspace));

/** Records the decision once (a second decision on the same request is refused). */
export async function decide(id: string, decision: "approved" | "rejected", userId: string) {
  const changed = await run("UPDATE approvals SET status = ?, decided_by = ?, decided_at = ? WHERE id = ? AND status = 'pending'", decision, userId, now(), id);
  if (!changed) return null;
  await audit("user", `approval.${decision}`, userId, id);
  return (await getApproval(id))!;
}

export async function finish(id: string, ok: boolean, result: unknown) {
  await run("UPDATE approvals SET status = ?, result = ? WHERE id = ?", ok ? "done" : "failed", JSON.stringify(result ?? null), id);
}
