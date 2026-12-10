import { HttpError, open } from "@/lib/api";
import { userFromRequest } from "@/lib/auth";
import { checkInbox } from "@/lib/inbox";
import { baseUrl } from "@/lib/outreach";
import { clientIp, hit } from "@/lib/rate-limit";

/**
 * Checks the reply mailbox now. Open, so a free scheduler (GitHub Actions) can wake the server and
 * trigger it; it reveals nothing and runs at most once a minute. Signed-in people may force a check.
 */
export const POST = open(async (req) => {
  if (!(await hit(`inbox:${clientIp(req)}`, 40, 3600))) throw new HttpError(429, "Too many requests");
  const user = await userFromRequest(req);
  const r = await checkInbox(baseUrl(req), Boolean(user));
  return user ? r : { ok: true };
});
