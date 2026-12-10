import { authed, body, str, HttpError } from "@/lib/api";
import { runSearch } from "@/lib/outreach";
import { wsOf } from "@/lib/workspace";

export const POST = authed(async ({ req, user }) => {
  const b = await body(req);
  const query = str(b.query, 80);
  const location = str(b.location, 120);
  if (!query || !location) throw new HttpError(400, "Enter a business type and an area");
  return runSearch(user.id, query, location, Number(b.limit) || 20, wsOf(user));
}, "discover");
