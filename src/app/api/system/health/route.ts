import { authed } from "@/lib/api";
import { healthChecks } from "@/lib/health";
import { hit } from "@/lib/rate-limit";

/** Live health of each provider (cached 60 s; ?refresh=1 re-checks, at most 6 times a minute). Never returns secrets. */
export const GET = authed(async ({ req, user }) => {
  const force = new URL(req.url).searchParams.get("refresh") === "1" && (await hit(`health:${user.id}`, 6, 60));
  return { checks: await healthChecks(force) };
});
