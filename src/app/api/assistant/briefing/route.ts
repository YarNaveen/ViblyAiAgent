import { authed } from "@/lib/api";
import { briefing } from "@/lib/assistant";

/** Opening briefing. `hour` is the user's local hour so the greeting matches their clock. */
export const GET = authed(async ({ req, user }) => {
  const h = Number(new URL(req.url).searchParams.get("hour"));
  return briefing(user, Number.isFinite(h) && h >= 0 && h < 24 ? h : new Date().getHours());
});
