import { WORK } from "@/content/work";

/**
 * The 7 sample websites Vibly built (served publicly at /work/<slug>). Each outreach message
 * links the one closest to the business's category, plus two others, so they see real work.
 */
const MATCH: [RegExp, string][] = [
  [/restaurant|food|biryani|dhaba|hotel|kitchen|meal|tiffin|sweet|bakery/i, "restaurant"],
  [/cafe|coffee|tea|juice|dessert|ice ?cream/i, "cafe"],
  [/clinic|doctor|hospital|dental|dentist|health|pharma|medical|physio|diagnostic|lab/i, "health-clinic"],
  [/fashion|cloth|boutique|saree|tailor|garment|jewel|footwear|shoe|apparel|textile/i, "fashion"],
  [/furniture|wood|sofa|mattress|carpent/i, "furniture"],
  [/interior|home|decor|paint|tile|real ?estate|architect|construction|hardware|electric/i, "home-interiors"],
  [/photo|studio|design|freelanc|consult|tutor|coach|salon|beauty|spa|gym|fitness/i, "portfolio"],
];

/**
 * Where the sample websites open for the person receiving the message. A localhost address only
 * works on this computer, so then the public preview (GitHub Pages) is used instead.
 * WEBSITES_BASE_URL overrides both.
 */
export const PUBLIC_WEBSITES = "https://yarnaveen.github.io/ViblyAiAgent";
export function siteBase(base: string) {
  const set = (process.env.WEBSITES_BASE_URL || "").trim().replace(/\/$/, "");
  if (set) return set;
  return /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:|\/|$)/i.test(base) ? PUBLIC_WEBSITES : base;
}

export function websiteFor(category: string) {
  const slug = MATCH.find(([re]) => re.test(category || ""))?.[1] || "portfolio";
  return WORK.find((w) => w.slug === slug) || WORK[0];
}

/** Links to the best-matching sample site first, then two others. */
export function websiteLinks(category: string, base: string, n = 3) {
  const first = websiteFor(category);
  const rest = WORK.filter((w) => w.slug !== first.slug);
  return [first, ...rest].slice(0, n).map((w) => ({ name: w.name, label: w.label, url: `${siteBase(base)}/work/${w.slug}/` }));
}

/** The plain-text block added to messages. */
export function websitesBlock(category: string, base: string) {
  const links = websiteLinks(category, base);
  return `Websites we have built:\n${links.map((l) => `• ${l.label}: ${l.url}`).join("\n")}`;
}

/** Replace the placeholders in a draft and add the website links once. */
export function fillLinks(body: string, l: { token: string; category: string }, base: string) {
  const sample = `${base}/s/${l.token}`;
  const block = websitesBlock(l.category, base);
  let out = body.replaceAll("{{SAMPLE_LINK}}", sample);
  out = out.includes("{{WEBSITES}}") ? out.replaceAll("{{WEBSITES}}", block) : out.includes("/work/") ? out : `${out}\n\n${block}`;
  return out;
}
