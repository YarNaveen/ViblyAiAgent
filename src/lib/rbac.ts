/**
 * Roles and permissions. Checked on every team route (lib/api.ts) and on every AI tool
 * (lib/agent/tools.ts), so the assistant can never do more than the person using it.
 *  owner    – everything, incl. team, sending switch and AI budget
 *  admin    – everything except team and the two money/sending switches
 *  operator – day-to-day work: discover, research, draft, approve & send
 *  viewer   – read only
 */
export const ROLES = ["owner", "admin", "operator", "viewer"] as const;
export type Role = (typeof ROLES)[number];

export const PERMISSIONS = {
  view: ["owner", "admin", "operator", "viewer"],
  discover: ["owner", "admin", "operator"],
  research: ["owner", "admin", "operator"],
  draft: ["owner", "admin", "operator"],
  edit_leads: ["owner", "admin", "operator"],
  approve_send: ["owner", "admin", "operator"],
  media: ["owner", "admin"],
  export: ["owner", "admin"],
  settings: ["owner"],
  team: ["owner"],
} as const satisfies Record<string, readonly Role[]>;
export type Permission = keyof typeof PERMISSIONS;

export const isRole = (r: unknown): r is Role => typeof r === "string" && (ROLES as readonly string[]).includes(r);
export const can = (role: string | undefined, p: Permission) => Boolean(role && (PERMISSIONS[p] as readonly string[]).includes(role));
export const permissionsFor = (role: string) => (Object.keys(PERMISSIONS) as Permission[]).filter((p) => can(role, p));
