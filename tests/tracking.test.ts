import { describe, expect, it } from "vitest";
import { addTracking, canTrack, clickUrl, linksIn, pixelUrl } from "../src/lib/outreach/tracking";

const BASE = "https://vibly-ai-agent.onrender.com";
const ID = "lm_0123456789abcdef0123";

describe("email tracking", () => {
  it("only tracks on a public https address", () => {
    expect(canTrack(BASE)).toBe(true);
    expect(canTrack("http://localhost:3000")).toBe(false);
    expect(canTrack("https://127.0.0.1:3000")).toBe(false);
    expect(canTrack("http://example.com")).toBe(false);
    expect(canTrack("not a url")).toBe(false);
  });

  it("adds a 1x1 pixel inside the email and wraps web links", () => {
    const html = `<div><p>Hi, see <a href="https://yarnaveen.github.io/x/?a=1&amp;b=2">our work</a></p><p>Stop: <a href="${BASE}/u/tok123">unsubscribe</a></p></div>`;
    const out = addTracking(html, BASE, ID);
    expect(out.endsWith("</div>")).toBe(true);
    expect(out).toContain(`<img src="${pixelUrl(BASE, ID)}"`);
    expect(out).toContain(clickUrl(BASE, ID, "https://yarnaveen.github.io/x/?a=1&b=2").replace(/&/g, "&amp;"));
    // The unsubscribe link is never wrapped.
    expect(out).toContain(`href="${BASE}/u/tok123"`);
  });

  it("leaves mailto and tel links alone", () => {
    const out = addTracking(`<div><a href="mailto:a@b.co">mail</a><a href="tel:+911234">call</a></div>`, BASE, ID);
    expect(out).toContain(`href="mailto:a@b.co"`);
    expect(out).toContain(`href="tel:+911234"`);
  });

  it("lists the real links of an email (the click tracker only redirects to these)", () => {
    expect(linksIn(`<a href="https://a.co/?x=1&amp;y=2">a</a><a href="https://b.co">b</a>`)).toEqual(["https://a.co/?x=1&y=2", "https://b.co"]);
  });
});
