import { afterEach, describe, expect, it } from "vitest";
import { fillLinks, websiteFor, websiteLinks } from "../src/lib/outreach/websites";
import { resetModelCooldown, tryModels } from "../src/lib/ai/fallback";
import { AiBusyError } from "../src/lib/ai/types";
import { env } from "../src/lib/config";
import { testPhoneRoute, testRoute } from "../src/lib/channels";

describe("sample website links", () => {
  it("matches the closest of the 10 sites", () => {
    expect(websiteFor("Restaurant").slug).toBe("restaurant");
    expect(websiteFor("Jewellery shop").slug).toBe("jewellery");
    expect(websiteFor("Dental clinic").slug).toBe("health-clinic");
    expect(websiteFor("something unknown").slug).toBe("portfolio");
  });
  it("links the match first, then two others", () => {
    const l = websiteLinks("Cafe", "https://x.test");
    expect(l).toHaveLength(3);
    expect(l[0].url).toBe("https://yarnaveen.github.io/ViblyAiAgent/sample-websites/cafe/");
    expect(new Set(l.map((x) => x.url)).size).toBe(3);
  });
  it("always links the always-awake public copy, wherever the app runs", () => {
    expect(websiteLinks("Cafe", "http://localhost:3100")[0].url).toBe("https://yarnaveen.github.io/ViblyAiAgent/sample-websites/cafe/");
  });
  it("fills the sample link and adds the websites once", () => {
    const out = fillLinks("Hi\n{{SAMPLE_LINK}}", { token: "abc", category: "Restaurant" }, "https://x.test");
    expect(out).toContain("https://x.test/s/abc");
    expect(out).toContain("https://yarnaveen.github.io/ViblyAiAgent/sample-websites/restaurant/");
    expect(fillLinks(out, { token: "abc", category: "Restaurant" }, "https://x.test")).toBe(out);
  });
});

describe("test mode", () => {
  const saved = { ...env };
  afterEach(() => Object.assign(env, saved));
  it("sends email to the test address, naming the real one", () => {
    Object.assign(env, { testMode: true, testEmail: "tester@example.com" });
    expect(testRoute("shop@example.com", "Hello")).toEqual({ to: "tester@example.com", subject: "[TEST → shop@example.com] Hello" });
  });
  it("holds email when test mode has no test address", () => {
    Object.assign(env, { testMode: true, testEmail: "" });
    expect(testRoute("shop@example.com", "Hello")).toBeNull();
  });
  it("routes WhatsApp to the test number", () => {
    Object.assign(env, { testMode: true, testPhone: "9876543210" });
    expect(testPhoneRoute("919999999999")).toBe("919876543210");
    Object.assign(env, { testMode: false });
    expect(testPhoneRoute("919999999999")).toBe("919999999999");
  });
});

describe("model fallback", () => {
  afterEach(resetModelCooldown);
  it("moves to the next model when one is busy", async () => {
    const tried: string[] = [];
    const r = await tryModels(["a", "b"], async (m) => { tried.push(m); if (m === "a") throw new AiBusyError("X", "quota per day"); return m; });
    expect(r).toBe("b");
    expect(tried).toEqual(["a", "b"]);
  });
  it("skips a model that ran out of daily quota on the next call", async () => {
    await tryModels(["a", "b"], async (m) => { if (m === "a") throw new AiBusyError("X", "used today's free quota (daily)"); return m; });
    const tried: string[] = [];
    await tryModels(["a", "b"], async (m) => { tried.push(m); return m; });
    expect(tried).toEqual(["b"]);
  });
  it("does not hide other errors", async () => {
    await expect(tryModels(["a", "b"], async () => { throw new Error("bad request"); })).rejects.toThrow("bad request");
  });
});

describe("email route", () => {
  const saved = { ...env };
  afterEach(() => Object.assign(env, saved));
  it("prefers Brevo, then Gmail", async () => {
    const { emailRoute } = await import("../src/lib/channels");
    Object.assign(env, { brevoKey: "k", outreachFrom: "Vibly <a@example.com>", smtpUser: "a@example.com", smtpPass: "p" });
    expect(emailRoute()).toBe("Brevo");
    Object.assign(env, { brevoKey: "" });
    expect(emailRoute()).toBe("Gmail");
  });
});

import { stripPrices } from "@/lib/outreach/prices";
describe("no prices in outreach", () => {
  it("removes price sentences and keeps the rest", () => {
    const out = stripPrices("Hello Team,\n\nSee your sample: https://x.test/s/abc\n\nPlans start at ₹499. Would you like to see your free samples?\n\nThanks");
    expect(out).not.toMatch(/₹|Plans start/);
    expect(out).toContain("Would you like to see your free samples?");
    expect(out).toContain("https://x.test/s/abc");
  });
  it("leaves normal text alone", () => {
    expect(stripPrices("We build websites for cafes.")).toBe("We build websites for cafes.");
  });
});
