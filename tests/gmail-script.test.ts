import { afterEach, describe, expect, it, vi } from "vitest";
import { env } from "@/lib/config";
import { emailRoute, sendEmail } from "@/lib/channels";
import { checkInbox } from "@/lib/inbox";
import { all, run } from "@/lib/db";
import { setTestMode } from "@/lib/flags";
import { makeLead } from "./helpers";

const saved = { url: env.gmailScriptUrl, secret: env.gmailScriptSecret };
afterEach(() => { Object.assign(env, { gmailScriptUrl: saved.url, gmailScriptSecret: saved.secret }); vi.unstubAllGlobals(); });
const useScript = (answer: (body: Record<string, unknown>) => unknown) => {
  Object.assign(env, { gmailScriptUrl: "https://script.google.com/macros/s/x/exec", gmailScriptSecret: "s3cret" });
  const calls: Record<string, unknown>[] = [];
  vi.stubGlobal("fetch", vi.fn(async (_url: string, init: RequestInit) => {
    const body = JSON.parse(String(init.body)) as Record<string, unknown>;
    calls.push(body);
    return new Response(JSON.stringify(answer(body)), { status: 200, headers: { "content-type": "application/json" } });
  }));
  return calls;
};

describe("Gmail helper (Apps Script)", () => {
  it("is used first for sending and passes the secret", async () => {
    const calls = useScript(() => ({ ok: true, id: "gmail-1" }));
    await setTestMode(false);
    expect(emailRoute()).toMatch(/Gmail/);
    const r = await sendEmail({ to: "shop@example.com", subject: "Hi", text: "Hello", html: "<p>Hello</p>" });
    expect(r).toEqual({ ok: true, id: "gmail-1" });
    expect(calls[0]).toMatchObject({ action: "send", to: "shop@example.com", subject: "Hi", secret: "s3cret" });
    await setTestMode(true);
  });
  it("reports Gmail's own error and never claims success", async () => {
    useScript(() => ({ ok: false, error: "Gmail's daily limit is used up." }));
    const r = await sendEmail({ to: "shop@example.com", subject: "Hi", text: "x", html: "x", system: true });
    expect(r.ok).toBe(false);
    expect(r.ok ? "" : r.error).toMatch(/daily limit/);
  });
  it("adds replies from known businesses once, and ignores everyone else", async () => {
    const email = `owner-${Date.now()}@cafe.example`;
    const leadId = await makeLead({ email });
    await run("DELETE FROM settings WHERE key = 'inbox_state'");
    const msgs = [
      { id: "m1", from: `Cafe Owner <${email}>`, subject: "Re: Hello", text: "Sounds good, tell me more.\n\nOn Mon, you wrote:\n> old text", at: Date.now() - 1000 },
      { id: "m2", from: "stranger@else.example", subject: "Offer", text: "Buy now", at: Date.now() - 500 },
    ];
    useScript((b) => (b.action === "replies" ? { ok: true, messages: msgs } : { ok: true }));
    expect((await checkInbox("http://x", true)).added).toBe(1);
    expect((await checkInbox("http://x", true)).added).toBe(0); // same messages again: not added twice
    const got = await all<{ body: string; direction: string }>("SELECT body, direction FROM lead_messages WHERE lead_id = ? AND direction = 'in'", leadId);
    expect(got).toHaveLength(1);
    expect(got[0].body).toContain("tell me more");
  });
});
