import { beforeAll, describe, expect, it } from "vitest";
import { createSessionToken } from "@/lib/auth";
import { insert, now, uid } from "@/lib/db";
import { makeDraft, makeLead, makeUser } from "./helpers";

// Every signed-up account gets its own empty workspace; the original team keeps "main".
type Handler = (req: Request, ctx: { params: Promise<Record<string, string>> }) => Promise<Response>;
const call = async (h: Handler, path: string, cookie: string, init: RequestInit = {}, params: Record<string, string> = {}) => {
  const res = await h(new Request(`http://localhost${path}`, { ...init, headers: { "content-type": "application/json", cookie, ...(init.headers || {}) } }), { params: Promise.resolve(params) });
  return { status: res.status, json: await res.json().catch(() => null) };
};

let main = "", guest = "", mainLead = "", guestLead = "", mainDraft = "";
beforeAll(async () => {
  const owner = await makeUser("owner");
  const gid = uid("usr_");
  await insert("users", { id: gid, email: `${gid}@example.test`, name: "Guest", password_hash: "x", role: "operator", workspace: gid, created_at: now() });
  main = `vo_session=${createSessionToken(owner.id, 0)}`;
  guest = `vo_session=${createSessionToken(gid, 0)}`;
  mainLead = await makeLead({ name: "Main Team Cafe" });
  guestLead = await makeLead({ name: "Guest Own Bakery", workspace: gid, created_by: gid });
  mainDraft = await makeDraft(mainLead);
});

describe("workspaces", () => {
  it("a new account sees only its own vendors, the team sees only theirs", async () => {
    const { GET } = await import("@/app/api/leads/route");
    const g = await call(GET as Handler, "/api/leads", guest);
    expect(g.status).toBe(200);
    expect(g.json.leads.map((l: { name: string }) => l.name)).toEqual(["Guest Own Bakery"]);
    const m = await call(GET as Handler, "/api/leads", main);
    const names = m.json.leads.map((l: { name: string }) => l.name);
    expect(names).toContain("Main Team Cafe");
    expect(names).not.toContain("Guest Own Bakery");
  });
  it("another workspace's vendor, message or draft can't be opened, approved or sent", async () => {
    const lead = await import("@/app/api/leads/[id]/route");
    expect((await call(lead.GET as Handler, `/api/leads/${mainLead}`, guest, {}, { id: mainLead })).status).toBe(404);
    expect((await call(lead.GET as Handler, `/api/leads/${guestLead}`, guest, {}, { id: guestLead })).status).toBe(200);
    const msg = await import("@/app/api/leads/messages/[id]/route");
    expect((await call(msg.PATCH as Handler, `/api/leads/messages/${mainDraft}`, guest, { method: "PATCH", body: JSON.stringify({ body: "hijack" }) }, { id: mainDraft })).status).toBe(404);
    const approve = await import("@/app/api/leads/approve/route");
    const r = await call(approve.POST as Handler, "/api/leads/approve", guest, { method: "POST", body: JSON.stringify({ messageIds: [mainDraft] }) });
    expect(r.json.approved ?? 0).toBe(0);
  });
  it("counts and the overview only include the workspace's own vendors", async () => {
    const { GET } = await import("@/app/api/leads/counts/route");
    const g = await call(GET as Handler, "/api/leads/counts", guest);
    expect(g.json.counts.all).toBe(1);
    const ov = await import("@/app/api/overview/route");
    const o = await call(ov.GET as Handler, "/api/overview", guest);
    expect(o.status).toBe(200);
    expect(JSON.stringify(o.json)).not.toContain("Main Team Cafe");
  });
  it("new sign-ups can work (operator role), not view-only", async () => {
    const { can } = await import("@/lib/rbac");
    expect(can("operator", "approve_send")).toBe(true);
    expect(can("operator", "settings")).toBe(false);
  });
});
