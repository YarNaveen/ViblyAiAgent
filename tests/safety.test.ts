import { describe, expect, it } from "vitest";
import { get, toPostgres } from "@/lib/db";
import { setSendingEnabled, setAiBudgetUsd } from "@/lib/flags";
import { aiStatus, setTestProvider } from "@/lib/ai";
import { can, permissionsFor } from "@/lib/rbac";
import { hit } from "@/lib/rate-limit";
import { fail, HttpError } from "@/lib/api";
import { safeUrl } from "@/lib/web";
import { normalizePhone, verifyMetaSignature, waLink } from "@/lib/channels";
import { approveAndSend, deliver, isSuppressed, suppress, type Lead, type LeadMessage } from "@/lib/outreach";
import { makeDraft, makeLead } from "./helpers";
import crypto from "node:crypto";

const BASE = "http://localhost:3100";
const lead = async (id: string) => (await get<Lead>("SELECT * FROM leads WHERE id = ?", id))!;
const msg = async (id: string) => (await get<LeadMessage>("SELECT * FROM lead_messages WHERE id = ?", id))!;

describe("AI availability is reported honestly", () => {
  it("says the provider is not configured when there is no key", async () => {
    const s = await aiStatus();
    expect(s.state).toBe("not_configured");
    expect(s.message).toMatch(/not configured/);
    expect(s.budgetUsd).toBe(0);
  });
  it("stays off without a key even if a budget is set", async () => {
    await setAiBudgetUsd(25);
    expect((await aiStatus()).state).toBe("not_configured");
    await setAiBudgetUsd(0);
  });
  it("never exposes the key in the status", async () => {
    process.env.ANTHROPIC_API_KEY = "sk-ant-test-secret-value";
    const s = await aiStatus();
    expect(s.state).toBe("no_budget");
    expect(JSON.stringify(s)).not.toContain("sk-ant");
    delete process.env.ANTHROPIC_API_KEY;
  });
  it("fake providers can't be installed outside tests", () => {
    const was = process.env.VITEST;
    delete process.env.VITEST;
    expect(() => setTestProvider(null)).toThrow(/only allowed in automated tests/);
    process.env.VITEST = was;
  });
});

describe("sending kill switch", () => {
  it("holds approved messages while sending is off and reports it honestly", async () => {
    const l = await makeLead();
    const m = await makeDraft(l);
    const r = await approveAndSend([m], BASE, "u_owner");
    expect(r.approved).toBe(1);
    expect(r.sent).toBe(0);
    expect(r.sendingOn).toBe(false);
    expect(r.note).toMatch(/Nothing was sent/);
    const after = await msg(m);
    expect(after.status).toBe("approved");
    expect(after.sent_at).toBeFalsy();
  });

  it("never fakes success when no email provider is set up", async () => {
    await setSendingEnabled(true);
    const l = await makeLead();
    const m = await makeDraft(l, { status: "approved" });
    const r = await deliver(await lead(l), await msg(m), BASE);
    expect(r.ok).toBe(false);
    await setSendingEnabled(false);
  });

  it("never sends to sample businesses", async () => {
    await setSendingEnabled(true);
    const l = await makeLead({ demo: 1 });
    const m = await makeDraft(l, { status: "approved" });
    const r = await deliver(await lead(l), await msg(m), BASE);
    expect(r).toMatchObject({ ok: false });
    expect(r.ok ? "" : r.error).toMatch(/Sample business/);
    await setSendingEnabled(false);
  });

  it("refuses unsubscribed addresses", async () => {
    await setSendingEnabled(true);
    await suppress("stop@shop.example", "unsubscribed");
    expect(await isSuppressed("STOP@shop.example")).toBe(true);
    const l = await makeLead({ email: "stop@shop.example" });
    const m = await makeDraft(l, { status: "approved" });
    const r = await deliver(await lead(l), await msg(m), BASE);
    expect(r.ok ? "" : r.error).toMatch(/unsubscribed/);
    await setSendingEnabled(false);
  });

  it("does not approve messages that are already sent", async () => {
    const l = await makeLead();
    const m = await makeDraft(l, { status: "sent" });
    const r = await approveAndSend([m], BASE, "u_owner");
    expect(r.approved).toBe(0);
  });
});

describe("roles", () => {
  it("only owners change settings or the team", () => {
    expect(can("owner", "settings")).toBe(true);
    expect(can("admin", "settings")).toBe(false);
    expect(can("operator", "team")).toBe(false);
  });
  it("viewers can only look", () => {
    expect(permissionsFor("viewer")).toEqual(["view"]);
    expect(can("viewer", "approve_send")).toBe(false);
    expect(can(undefined, "view")).toBe(false);
  });
});

describe("rate limit", () => {
  it("blocks after the limit within the window", async () => {
    const b = `t:${crypto.randomUUID()}`;
    expect(await hit(b, 2, 60)).toBe(true);
    expect(await hit(b, 2, 60)).toBe(true);
    expect(await hit(b, 2, 60)).toBe(false);
  });
});

describe("errors", () => {
  it("hides internal error details behind a reference id", async () => {
    const res = fail(new Error("connection string postgres://secret@host"));
    expect(res.status).toBe(500);
    const j = await res.json();
    expect(j.error).not.toMatch(/secret|postgres/);
    expect(j.error).toMatch(/ref [0-9a-f]{8}/);
  });
  it("keeps known error messages", async () => {
    const res = fail(new HttpError(403, "Not allowed"));
    expect(res.status).toBe(403);
    expect((await res.json()).error).toBe("Not allowed");
  });
});

describe("web safety (SSRF)", () => {
  it.each(["http://localhost/", "http://127.0.0.1/", "http://10.0.0.5/", "http://192.168.1.1/", "http://169.254.169.254/latest", "http://[::1]/", "ftp://example.com", "http://example.com:8080/", "http://user:pw@example.com/"])("blocks %s", (u) => {
    expect(safeUrl(u)).toBeNull();
  });
  it("allows normal public sites", () => {
    expect(safeUrl("https://www.example.com/about")?.hostname).toBe("www.example.com");
  });
});

describe("channels", () => {
  it("normalises Indian mobile numbers", () => {
    expect(normalizePhone("98765 43210")).toBe("919876543210");
    expect(normalizePhone("+91 98765-43210")).toBe("919876543210");
    expect(normalizePhone("098765 43210")).toBe("919876543210");
    expect(normalizePhone("080 4123 4567")).toBe("918041234567");
    expect(normalizePhone("0044 20 7946 0958")).toBe("442079460958");
  });
  it("builds wa.me links without leaking anything else", () => {
    expect(waLink("+91 98765 43210", "Hi")).toBe("https://wa.me/919876543210?text=Hi");
    expect(waLink("")).toBe("");
  });
  it("verifies Meta webhook signatures", () => {
    const raw = '{"a":1}';
    const sig = "sha256=" + crypto.createHmac("sha256", "app-secret").update(raw).digest("hex");
    expect(verifyMetaSignature(raw, sig, "app-secret")).toBe(true);
    expect(verifyMetaSignature(raw, sig, "other")).toBe(false);
    expect(verifyMetaSignature(raw, null, "app-secret")).toBe(false);
  });
});

describe("Postgres placeholders", () => {
  it("converts ? to $n outside quotes and LIKE to ILIKE", () => {
    expect(toPostgres("SELECT * FROM t WHERE a = ? AND b LIKE ? AND c = '?'")).toBe("SELECT * FROM t WHERE a = $1 AND b ILIKE $2 AND c = '?'");
  });
});

describe("Supabase Row Level Security", () => {
  it("knows every table, so each one gets RLS switched on", async () => {
    const { tableNames } = await import("@/lib/db");
    const names = tableNames();
    expect(names.length).toBeGreaterThanOrEqual(17);
    for (const t of ["users", "leads", "lead_messages", "approvals", "agent_runs", "chat_turns", "cost_ledger", "settings"]) expect(names).toContain(t);
  });
});
