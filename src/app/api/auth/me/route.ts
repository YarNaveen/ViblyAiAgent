import { open } from "@/lib/api";
import { hasUsers, userFromRequest } from "@/lib/auth";
import { permissionsFor } from "@/lib/rbac";

export const GET = open(async (req) => {
  const user = await userFromRequest(req);
  return { user, permissions: user ? permissionsFor(user.role) : [], setupNeeded: !(await hasUsers()) };
});
