import { all, get } from "./db";

/**
 * Workspaces keep each account's vendors apart. The original team shares "main"; a person who
 * signs up gets a fresh, empty workspace (their own user id). Every vendor, search and message is
 * only visible inside its workspace. Emails still all go out from the one company sender.
 */
export const MAIN_WORKSPACE = "main";
export const wsOf = (u: { workspace?: string } | null | undefined) => u?.workspace || MAIN_WORKSPACE;

/** True if the vendor belongs to this workspace. */
export const leadInWorkspace = async (leadId: string, ws: string) =>
  Boolean(await get("SELECT id FROM leads WHERE id = ? AND workspace = ?", leadId, ws));

/** Keeps only vendor ids from this workspace. */
export async function ownLeadIds(ids: string[], ws: string) {
  if (!ids.length) return [];
  const rows = await all<{ id: string }>(`SELECT id FROM leads WHERE workspace = ? AND id IN (${ids.map(() => "?").join(",")})`, ws, ...ids);
  const ok = new Set(rows.map((r) => r.id));
  return ids.filter((id) => ok.has(id));
}

/** Keeps only message ids whose vendor is in this workspace. */
export async function ownMessageIds(ids: string[], ws: string) {
  if (!ids.length) return [];
  const rows = await all<{ id: string }>(`SELECT m.id FROM lead_messages m JOIN leads l ON l.id = m.lead_id WHERE l.workspace = ? AND m.id IN (${ids.map(() => "?").join(",")})`, ws, ...ids);
  const ok = new Set(rows.map((r) => r.id));
  return ids.filter((id) => ok.has(id));
}
