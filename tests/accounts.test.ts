import { describe, expect, it } from "vitest";
import { checkCode, checkToken, codeCooldown, consumeToken, issueCode, issueToken, passwordProblem } from "@/lib/accounts";
import { createSessionToken, SESSION_COOKIE, userFromRequest } from "@/lib/auth";
import { run } from "@/lib/db";
import { setTestMode, testModeOn } from "@/lib/flags";
import { testRoute } from "@/lib/channels";
import { makeUser } from "./helpers";

describe("password links", () => {
  it("work once, then stop", async () => {
    const u = await makeUser("operator");
    const raw = await issueToken(u.id, "reset");
    const t = await checkToken(raw);
    expect(t?.user.id).toBe(u.id);
    await consumeToken(t!.token.id);
    expect(await checkToken(raw)).toBeNull();
  });
  it("stop working after they expire", async () => {
    const u = await makeUser("viewer");
    const raw = await issueToken(u.id, "reset");
    await run("UPDATE password_tokens SET expires_at = ? WHERE user_id = ?", new Date(Date.now() - 1000).toISOString(), u.id);
    expect(await checkToken(raw)).toBeNull();
  });
  it("a new link replaces the older one", async () => {
    const u = await makeUser("operator");
    const first = await issueToken(u.id, "reset");
    const second = await issueToken(u.id, "reset");
    expect(await checkToken(first)).toBeNull();
    expect((await checkToken(second))?.user.id).toBe(u.id);
  });
  it("reject made-up links and short passwords", async () => {
    expect(await checkToken("not-a-real-token")).toBeNull();
    expect(await checkToken("")).toBeNull();
    expect(passwordProblem("short")).toMatch(/8 characters/);
    expect(passwordProblem("long enough")).toBe("");
  });
});

describe("test mode switch", () => {
  it("can be turned off so emails go to the real business", async () => {
    await setTestMode(false);
    expect(await testModeOn()).toBe(false);
    expect(testRoute("shop@example.com", "Hi", await testModeOn())).toEqual({ to: "shop@example.com", subject: "Hi" });
    await setTestMode(true);
    expect(await testModeOn()).toBe(true);
  });
});

describe("email verification codes", () => {
  it("accept the right code once", async () => {
    const u = await makeUser("viewer");
    const code = await issueCode(u.id);
    expect(code).toMatch(/^\d{6}$/);
    expect(await checkCode(u.id, code)).toBe("ok");
    expect(await checkCode(u.id, code)).toBe("expired");
  });
  it("count wrong tries and lock after five", async () => {
    const u = await makeUser("viewer");
    const code = await issueCode(u.id);
    const wrong = code === "000000" ? "111111" : "000000";
    for (let i = 0; i < 4; i++) expect(await checkCode(u.id, wrong)).toBe("wrong");
    expect(await checkCode(u.id, wrong)).toBe("too_many");
    expect(await checkCode(u.id, code)).toBe("too_many");
  });
  it("expire after ten minutes, and a new code replaces the old one", async () => {
    const u = await makeUser("viewer");
    const old = await issueCode(u.id);
    const fresh = await issueCode(u.id);
    if (old !== fresh) expect(await checkCode(u.id, old)).toBe("wrong");
    await run("UPDATE email_codes SET expires_at = ? WHERE user_id = ?", new Date(Date.now() - 1000).toISOString(), u.id);
    expect(await checkCode(u.id, fresh)).toBe("expired");
  });
  it("can only be resent once a minute", async () => {
    const u = await makeUser("viewer");
    expect(await codeCooldown(u.id)).toBe(0);
    await issueCode(u.id);
    expect(await codeCooldown(u.id)).toBeGreaterThan(50);
  });
});

describe("account status", () => {
  it("only active accounts get a session", async () => {
    const u = await makeUser("viewer");
    const req = () => new Request("http://x/", { headers: { cookie: `${SESSION_COOKIE}=${createSessionToken(u.id, 0)}` } });
    expect((await userFromRequest(req()))?.id).toBe(u.id);
    await run("UPDATE users SET status = 'pending' WHERE id = ?", u.id);
    expect(await userFromRequest(req())).toBeNull();
    await run("UPDATE users SET status = 'unverified' WHERE id = ?", u.id);
    expect(await userFromRequest(req())).toBeNull();
  });
});
