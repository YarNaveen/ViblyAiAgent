import { authed, body, param, str, HttpError } from "@/lib/api";
import { audit, get, now, run, update } from "@/lib/db";
import type { LeadMessage } from "@/lib/outreach";
import type { User } from "@/lib/auth";
import { wsOf } from "@/lib/workspace";

const find = async (id: string, user: User) => {
  const m = await get<LeadMessage>("SELECT m.* FROM lead_messages m JOIN leads l ON l.id = m.lead_id WHERE m.id = ? AND l.workspace = ?", id, wsOf(user));
  if (!m) throw new HttpError(404, "Message not found");
  return m;
};

/** Edit a draft before approving it. */
export const PATCH = authed(async ({ params, req, user }) => {
  const m = await find(param(params, "id"), user);
  if (!["draft", "failed"].includes(m.status)) throw new HttpError(400, "Only drafts can be edited");
  const b = await body(req);
  await update("lead_messages", m.id, { subject: str(b.subject, 200) || m.subject, body: str(b.body, 6000) || m.body });
  return { message: await find(m.id, user) };
}, "draft");

/** Mark a manual (phone/WhatsApp) message as sent by you. */
export const POST = authed(async ({ params, user }) => {
  const m = await find(param(params, "id"), user);
  if (m.status !== "draft") throw new HttpError(400, "Already handled");
  await update("lead_messages", m.id, { status: "sent", external_id: "manual", sent_at: now(), needs_human: false, approved_by: user.id, approved_at: now() });
  await run("UPDATE leads SET status = CASE WHEN status IN ('new','drafted') THEN 'contacted' ELSE status END, last_contact_at = ?, updated_at = ? WHERE id = ?", now(), now(), m.lead_id);
  await audit("user", "messages.sent_manually", user.id, m.lead_id, { message: m.id });
  return { ok: true };
}, "approve_send");

/** Discard a draft. */
export const DELETE = authed(async ({ params, user }) => {
  const m = await find(param(params, "id"), user);
  if (["draft", "failed", "approved"].includes(m.status)) await update("lead_messages", m.id, { status: "skipped", needs_human: false });
  await audit("user", "messages.discard", user.id, m.lead_id, { message: m.id });
  return { ok: true };
}, "draft");
