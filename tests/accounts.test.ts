import { describe, expect, it } from "vitest";
import { checkToken, consumeToken, issueToken, passwordProblem } from "@/lib/accounts";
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
