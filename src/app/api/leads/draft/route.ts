import { authed, body, HttpError } from "@/lib/api";
import { draftForLeads } from "@/lib/outreach";
import { ownLeadIds, wsOf } from "@/lib/workspace";

export const POST = authed(async ({ req, user }) => {
  const b = await body<{ ids?: unknown }>(req);
  const ids = await ownLeadIds(Array.isArray(b.ids) ? b.ids.filter((x): x is string => typeof x === "string").slice(0, 50) : [], wsOf(user));
  if (!ids.length) throw new HttpError(400, "Select at least one business");
  return draftForLeads(ids);
}, "draft");
