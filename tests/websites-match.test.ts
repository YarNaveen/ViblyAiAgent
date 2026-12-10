import { describe, expect, it } from "vitest";
import { websiteFor, websiteLinks } from "@/lib/outreach/websites";

describe("sample website matching", () => {
  it.each([
    ["Jewellery shops", "jewellery"],
    ["Gold & diamond showroom", "jewellery"],
    ["Schools", "school"],
    ["Preschools & play schools", "school"],
    ["Coaching centres", "school"],
    ["Fitness centres", "fitness"],
    ["Fitness training centre", "fitness"],
    ["Yoga studios", "fitness"],
    ["Fashion boutiques", "fashion"],
    ["Cafes", "cafe"],
    ["Beauty salons", "portfolio"],
  ])("%s → %s", (category, slug) => {
    expect(websiteFor(category).slug).toBe(slug);
  });

  it("links the match first, then two others, on GitHub Pages", () => {
    const l = websiteLinks("Schools", "");
    expect(l).toHaveLength(3);
    expect(l[0].url).toBe("https://yarnaveen.github.io/ViblyAiAgent/sample-websites/school/");
    expect(new Set(l.map((x) => x.url)).size).toBe(3);
  });
});
