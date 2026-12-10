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

const MATCH: [RegExp, string][] = [
  [/jewel|gold|diamond|ornament|silver|pearl/i, "jewellery"],
  [/gym|fitness|yoga|crossfit|zumba|martial|boxing|sports club|pilates/i, "fitness"],
  [/school|college|academy|coaching|tuition|training cent|kindergarten|preschool|play ?school|montessori|institute|education|tutor/i, "school"],
  [/restaurant|food|biryani|dhaba|hotel|kitchen|meal|tiffin|sweet|bakery/i, "restaurant"],
  [/cafe|coffee|tea|juice|dessert|ice ?cream/i, "cafe"],
  [/clinic|doctor|hospital|dental|dentist|health|pharma|medical|physio|diagnostic|lab/i, "health-clinic"],
  [/fashion|cloth|boutique|saree|tailor|garment|footwear|shoe|apparel|textile/i, "fashion"],
  [/furniture|wood|sofa|mattress|carpent/i, "furniture"],
  [/interior|home|decor|paint|tile|real ?estate|architect|construction|hardware|electric/i, "home-interiors"],
  [/photo|studio|design|freelanc|consult|salon|beauty|spa/i, "portfolio"],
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

export function websiteFor(category: string) {
  const slug = MATCH.find(([re]) => re.test(category || ""))?.[1] || "portfolio";
  return SITES.find((w) => w.slug === slug) || SITES[0];
}

/** Links to the best-matching sample site first, then two others. */
export function websiteLinks(category: string, base: string, n = 3) {
  const first = websiteFor(category);
  const rest = SITES.filter((w) => w.slug !== first.slug);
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
