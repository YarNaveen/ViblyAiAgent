import { authed, body, param, str, HttpError } from "@/lib/api";
import { get, now, run, update } from "@/lib/db";
import type { LeadMessage } from "@/lib/outreach";

const find = (id: string) => {
  const m = get<LeadMessage>("SELECT * FROM lead_messages WHERE id = ?", id);
  if (!m) throw new HttpError(404, "Message not found");
  return m;
};

/** Edit a draft before approving it. */
export const PATCH = authed(async ({ params, req }) => {
  const m = find(param(params, "id"));
  if (!["draft", "failed"].includes(m.status)) throw new HttpError(400, "Only drafts can be edited");
  const b = await body(req);
  update("lead_messages", m.id, { subject: str(b.subject, 200) || m.subject, body: str(b.body, 6000) || m.body });
  return { message: find(m.id) };
});

/** Mark a manual (phone/WhatsApp) message as sent by you. */
export const POST = authed(({ params }) => {
  const m = find(param(params, "id"));
  if (m.status !== "draft") throw new HttpError(400, "Already handled");
  update("lead_messages", m.id, { status: "sent", external_id: "manual", sent_at: now(), needs_human: false });
  run("UPDATE leads SET status = CASE WHEN status IN ('new','drafted') THEN 'contacted' ELSE status END, last_contact_at = ?, updated_at = ? WHERE id = ?", now(), now(), m.lead_id);
  return { ok: true };
});

/** Discard a draft. */
export const DELETE = authed(({ params }) => {
  const m = find(param(params, "id"));
  if (m.status === "draft" || m.status === "failed") update("lead_messages", m.id, { status: "skipped", needs_human: false });
  return { ok: true };
});
