import { open } from "@/lib/api";
import { hasUsers, userFromRequest } from "@/lib/auth";

export const GET = open((req) => ({ user: userFromRequest(req), setupNeeded: !hasUsers() }));
