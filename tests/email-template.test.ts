import { describe, expect, it } from "vitest";
import { bodyToHtml, bodyToText, bodyToWhatsApp, buildEmail, industryFor, subjectFor } from "../src/lib/outreach/email-template";
import { fillLinks, OUR_WEBSITE } from "../src/lib/outreach/websites";

const sig = { name: "Naveen Y.", phone: "7036282178", tagline: "" };

describe("first outreach email", () => {
  it("follows the house format for a café", () => {
    const b = buildEmail({ name: "Koki Coffee", category: "Cafe" }, sig);
    expect(b).toMatch(/^Hello Team Koki Coffee,/);
    // The matching website and our own website come first, before the story.
    const ref = b.indexOf("https://yarnaveen.github.io/ViblyAiAgent/sample-websites/cafe/");
    const ours = b.indexOf(OUR_WEBSITE);
    expect(ref).toBeGreaterThan(0);
    expect(ours).toBeGreaterThan(ref);
    expect(ours).toBeLessThan(b.indexOf("small story"));
    for (const h of ["Why a website matters", "Why short videos matter", "What Vibly can do for Koki Coffee", "How it works", "More websites we've built"]) expect(b).toContain(h);
    // No personal sample page: nothing was built with their name.
    expect(b).not.toContain("{{SAMPLE_LINK}}");
    expect(b).not.toMatch(/sample is already ready/i);
    expect(b).toContain("**Naveen Y.**");
    expect(b).toContain("📞 **7036282178**");
    expect(b).not.toMatch(/₹|rs\.?\s*\d|price/i);
  });
  it("does not reuse café wording for other industries", () => {
    for (const cat of ["Jewellery shop", "Beauty salon", "Dental clinic", "Boutique", "Gym", "School"]) {
      const b = buildEmail({ name: "Star", category: cat }, sig);
      expect(b).not.toMatch(/coffee|café/i);
    }
    expect(industryFor("Jewellery shop").key).toBe("jewellery");
    expect(industryFor("Unknown thing").key).toBe("general");
    expect(buildEmail({ name: "Glow", category: "Beauty salon" }, sig)).toContain("with client permission");
  });
  it("uses the AI's story and closing when given, and the preset otherwise", () => {
    const b = buildEmail({ name: "X", category: "Cafe", area: "Gachibowli" }, sig, { story: "STORY TEXT HERE." });
    expect(b).toContain("STORY TEXT HERE.");
    expect(b).toContain(industryFor("Cafe").closing("X"));
    expect(subjectFor("Koki Coffee (sample)", "Cafe")).toBe("☕ Koki Coffee, we made a website idea for you (2-minute look!)");
  });
  it("says honestly when the example is a different kind of business", () => {
    const soap = buildEmail({ name: "Swati Soaps", category: "Soap shop" }, sig);
    expect(soap).toContain("Here's a website we designed for a fashion label. Swati Soaps could look just as good online:");
    expect(soap).not.toMatch(/photographer portfolio website to show/i);
    const salon = buildEmail({ name: "Glow", category: "Beauty salon" }, sig);
    expect(salon).toContain("Here's a website we designed for a");
    const school = buildEmail({ name: "Bright", category: "School" }, sig);
    expect(school).toContain("We designed this school website to show how Bright could look online:");
  });
  it("renders bold, lists and links as HTML and strips markers in text", () => {
    const body = fillLinks(buildEmail({ name: "Koki <Coffee>", category: "Cafe" }, sig), { token: "t1", category: "Cafe" }, "https://app.test");
    const html = bodyToHtml(body);
    expect(html).toContain("<strong>Naveen Y.</strong>");
    expect(html).toContain("<ul");
    expect(html).toContain('<a href="https://yarnaveen.github.io/ViblyAiAgent/sample-websites/cafe/"');
    expect(html).toContain("Koki &lt;Coffee&gt;");
    expect(html).not.toContain("**");
    expect(bodyToText(body)).not.toContain("**");
    expect(bodyToWhatsApp("**Hi** there")).toBe("*Hi* there");
    // The websites are already in the body: not added a second time.
    expect(body.match(/sample-websites\/cafe\//g)).toHaveLength(1);
  });
});
