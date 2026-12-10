import { describe, expect, it } from "vitest";
import { bodyToHtml, bodyToText, bodyToWhatsApp, buildEmail, industryFor, subjectFor } from "../src/lib/outreach/email-template";
import { fillLinks } from "../src/lib/outreach/websites";

const sig = { name: "Naveen Y.", phone: "7036282178", tagline: "" };

describe("first outreach email", () => {
  it("follows the house format for a café", () => {
    const b = buildEmail({ name: "Koki Coffee", category: "Cafe" }, sig);
    expect(b).toMatch(/^Hello Team Koki Coffee,/);
    expect(b).toContain("I'm Naveen, and I work on Vibly");
    expect(b).toContain("https://yarnaveen.github.io/ViblyAiAgent/sample-websites/cafe/");
    for (const h of ["Explore More of My Website Work", "Let's Make Koki Coffee More Visible!", "How Vibly Works", "One Small Question!"]) expect(b).toContain(h);
    expect(b).toContain("{{SAMPLE_LINK}}");
    expect(b).toContain("**Naveen Y.**");
    expect(b).toContain("📞 **7036282178**");
    expect(b).not.toMatch(/₹|rs\.?\s*\d|price/i);
  });
  it("does not reuse café wording for other industries", () => {
    for (const cat of ["Jewellery shop", "Beauty salon", "Dental clinic", "Boutique", "Gym"]) {
      const b = buildEmail({ name: "Star", category: cat }, sig);
      expect(b).not.toMatch(/coffee|café/i);
    }
    expect(industryFor("Jewellery shop").key).toBe("jewellery");
    expect(industryFor("Unknown thing").key).toBe("general");
    expect(buildEmail({ name: "Glow", category: "Beauty salon" }, sig)).toContain("with client permission");
  });
  it("uses the AI's personal parts when given, and the preset otherwise", () => {
    const b = buildEmail({ name: "X", category: "Cafe" }, sig, { hook: "HOOK?", features: ["a", "b"] });
    expect(b).toContain("HOOK?");
    expect(b).toContain("- ☕ Your coffee menu"); // 2 features is not 6: preset kept
    expect(subjectFor("Koki Coffee (sample)", "Cafe")).toBe("☕ Let's help more people discover Koki Coffee");
  });
  it("renders bold, lists and links as HTML and strips markers in text", () => {
    const body = fillLinks(buildEmail({ name: "Koki <Coffee>", category: "Cafe" }, sig), { token: "t1", category: "Cafe" }, "https://app.test");
    const html = bodyToHtml(body);
    expect(html).toContain("<strong>Naveen Y.</strong>");
    expect(html).toContain("<ul");
    expect(html).toContain("<ol");
    expect(html).toContain('<a href="https://app.test/s/t1"');
    expect(html).toContain("Koki &lt;Coffee&gt;");
    expect(html).not.toContain("**");
    expect(bodyToText(body)).not.toContain("**");
    expect(bodyToWhatsApp("**Hi** there")).toBe("*Hi* there");
    // The websites are already in the body: not added a second time.
    expect(body.match(/sample-websites\/cafe\//g)).toHaveLength(1);
  });
});
