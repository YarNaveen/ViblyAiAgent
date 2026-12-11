import { authed, body } from "@/lib/api";
import { approveAndSend, baseUrl, sendQueued } from "@/lib/outreach";
import { ownMessageIds, wsOf } from "@/lib/workspace";

/** Approve a batch of drafted messages and send as many as today's limit allows (if sending is on). */
export const POST = authed(async ({ req, user }) => {
  const b = await body<{ messageIds?: unknown }>(req);
  const ids = await ownMessageIds(Array.isArray(b.messageIds) ? b.messageIds.filter((x): x is string => typeof x === "string").slice(0, 200) : [], wsOf(user));
  return ids.length ? approveAndSend(ids, baseUrl(req), user.id) : sendQueued(baseUrl(req), wsOf(user));
}, "approve_send");
