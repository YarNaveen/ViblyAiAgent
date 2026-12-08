import { authed } from "@/lib/api";
import { listRuns } from "@/lib/agent/runtime";

/** The signed-in person's recent agent tasks (status, steps, last progress). */
export const GET = authed(async ({ user }) => ({ runs: await listRuns(user.id) }));
