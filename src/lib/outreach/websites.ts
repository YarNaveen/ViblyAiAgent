import { WORK } from "@/content/work";
import { stripPrices } from "./prices";
import { bodyToWhatsApp } from "./email-template";

export { stripPrices };

/**
 * The 10 sample websites Vibly built (static copies in public/sample-websites, served at
 * /sample-websites/<slug>/). Each outreach message
 * links the one closest to the business's category, plus two others, so they see real work.
 * The first 7 come from WORK; the last 3 are hand-written static pages.
 */
type Site = { slug: string; name: string; label: string };
const SITES: Site[] = [
  ...WORK.map(({ slug, name, label }) => ({ slug, name, label })),
  { slug: "jewellery", name: "Swarnika Fine Jewellery", label: "Jewellery store" },
  { slug: "school", name: "Brightwings School", label: "School" },
  { slug: "fitness", name: "Forge Fitness Club", label: "Gym & fitness club" },
];

/** [category pattern, sample site, is it the same kind of business?] */
const MATCH: [RegExp, string, boolean?][] = [
  [/jewel|gold|diamond|ornament|silver|pearl/i, "jewellery", true],
  [/gym|fitness|yoga|crossfit|zumba|martial|boxing|sports club|pilates/i, "fitness", true],
  [/school|college|academy|coaching|tuition|training cent|kindergarten|preschool|play ?school|montessori|institute|education|tutor/i, "school", true],
  [/restaurant|food|biryani|dhaba|hotel|kitchen|meal|tiffin|sweet|bakery/i, "restaurant", true],
  [/cafe|coffee|tea|juice|dessert|ice ?cream/i, "cafe", true],
  [/clinic|doctor|hospital|dental|dentist|health|pharma|medical|physio|diagnostic|lab/i, "health-clinic", true],
  [/fashion|cloth|boutique|saree|tailor|garment|footwear|shoe|apparel|textile/i, "fashion", true],
  // No salon sample site yet: the fashion site is the closest in style.
  [/salon|beauty|spa|parlour|parlor|makeup|bridal|nail|hair/i, "fashion"],
  [/furniture|wood|sofa|mattress|carpent/i, "furniture", true],
  [/interior|home|decor/i, "home-interiors", true],
  [/paint|tile|real ?estate|architect|construction|hardware|electric/i, "home-interiors"],
  [/photo|studio|design|freelanc|consult/i, "portfolio", true],
  // Other shops and stores: the boutique site is the closest store-style example.
  [/shop|store|retail|mart|market|super|mobile|optic|gift|soap|cosmetic|toy|book|pet|florist|flower/i, "fashion"],
];

/**
 * Where the sample websites open for the person receiving the message: GitHub Pages by default,
 * because it is always awake (the free Render server sleeps and takes up to a minute to wake),
 * and a localhost address would only work on this computer. WEBSITES_BASE_URL overrides it.
 */
export const PUBLIC_WEBSITES = "https://yarnaveen.github.io/ViblyAiAgent";
export function siteBase(_base?: string) {
  const set = (process.env.WEBSITES_BASE_URL || "").trim().replace(/\/$/, "");
  return set || PUBLIC_WEBSITES;
}
/** Public address of one sample website. */
export const websiteUrl = (slug: string, base?: string) => `${siteBase(base)}/sample-websites/${slug}/`;

/** The closest sample site, and whether it is for the same kind of business (exact) or just a similar style. */
export function websiteMatch(category: string) {
  const m = MATCH.find(([re]) => re.test(category || ""));
  const slug = m?.[1] || "portfolio";
  return { site: SITES.find((w) => w.slug === slug) || SITES[0], exact: Boolean(m?.[2]) };
}
export const websiteFor = (category: string) => websiteMatch(category).site;

/** Vibly's own website, shown near the top of every first email. VIBLY_WEBSITE overrides it. */
export const OUR_WEBSITE = (process.env.VIBLY_WEBSITE || "").trim() || "https://yarnaveen.github.io/Vibly/";

/** For each sample site, the two others closest to it (shown as "More websites we've built"). */
const RELATED: Record<string, [string, string]> = {
  restaurant: ["cafe", "portfolio"],
  cafe: ["restaurant", "portfolio"],
  "health-clinic": ["fitness", "school"],
  fitness: ["health-clinic", "school"],
  school: ["fitness", "health-clinic"],
  fashion: ["jewellery", "portfolio"],
  jewellery: ["fashion", "home-interiors"],
  furniture: ["home-interiors", "fashion"],
  "home-interiors": ["furniture", "portfolio"],
  portfolio: ["cafe", "fashion"],
};

/** Links to the best-matching sample site first, then the two most related ones. */
export function websiteLinks(category: string, base: string, n = 3) {
  const first = websiteFor(category);
  const related = (RELATED[first.slug] || []).map((s) => SITES.find((w) => w.slug === s)).filter((w): w is Site => Boolean(w));
  const rest = [...related, ...SITES.filter((w) => w.slug !== first.slug && !related.includes(w))];
  return [first, ...rest].slice(0, n).map((w) => ({ name: w.name, label: w.label, url: websiteUrl(w.slug, base) }));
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
  let out = stripPrices(body).replaceAll("{{SAMPLE_LINK}}", sample);
  out = out.includes("{{WEBSITES}}") ? out.replaceAll("{{WEBSITES}}", block) : /\/(work|sample-websites)\//.test(out) ? out : `${out}\n\n${block}`;
  return out;
}

/** The same message for WhatsApp: links filled, **bold** turned into WhatsApp's *bold*. */
export const whatsappText = (body: string, l: { token: string; category: string }, base: string) => bodyToWhatsApp(fillLinks(body, l, base));
