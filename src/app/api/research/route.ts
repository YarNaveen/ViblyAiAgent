import { authed, body, HttpError } from "@/lib/api";
import { requestResearch } from "@/lib/research";

/** Queue research for selected businesses (free rules mode, or Claude within the AI budget). */
export const POST = authed(async ({ req, user }) => {
  const b = await body<{ ids?: unknown }>(req);
  const ids = Array.isArray(b.ids) ? b.ids.filter((x): x is string => typeof x === "string").slice(0, 100) : [];
  if (!ids.length) throw new HttpError(400, "Select at least one business");
  return requestResearch(ids, user.id);
}, "research");
