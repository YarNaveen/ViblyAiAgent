/**
 * Registers every image in public/demo-posters as demo media, with its business type taken from the
 * file name (e.g. "cafe3.jpg" → cafe, "Hospitals1.jpg" → healthcare), and removes library entries
 * whose poster file no longer exists. Images are referenced in place: nothing is copied or edited.
 * AI-generated videos in public/demo-videos named <type>-<n>.mp4 are registered the same way.
 * Uses DATABASE_URL from .env.local.
 *
 *   node scripts/register-demo-posters.mjs
 */
import crypto from "node:crypto";
import fs from "node:fs";
import postgres from "postgres";

for (const line of fs.readFileSync(new URL("../.env.local", import.meta.url), "utf8").split(/\r?\n/)) {
  const i = line.indexOf("=");
  if (i > 0 && !line.startsWith("#") && !process.env[line.slice(0, i)]) process.env[line.slice(0, i)] = line.slice(i + 1);
}
if (!process.env.DATABASE_URL) { console.error("DATABASE_URL is not set in .env.local"); process.exit(1); }

/** File name → business type. First match wins. */
const RULES = [
  [/^397123135_/i, "jewellery", "Jewellery special offer"],
  [/jewel/i, "jewellery"], [/cafe/i, "cafe"], [/fastfood|restaurant/i, "restaurant"], [/furniture/i, "furniture"],
  [/dental|hospital/i, "healthcare"], [/salon|beauty/i, "salon"], [/gym/i, "gym"], [/travel/i, "travel"],
  [/fashion/i, "fashion"], [/real_?estate/i, "real_estate"],
  [/^PodCost1\./i, "general", "We are open"], [/podcost|podcast/i, "media"],
  [/greeting|christmas/i, "general"],
];
const LABEL = { jewellery: "Jewellery", cafe: "Café", restaurant: "Restaurant", furniture: "Furniture", healthcare: "Health", salon: "Salon & beauty", gym: "Gym", travel: "Travel", fashion: "Fashion", real_estate: "Real estate", media: "Podcast", education: "School", general: "Business" };

const dir = new URL("../public/demo-posters/", import.meta.url);
const files = fs.readdirSync(dir).filter((f) => /\.(jpe?g|png|webp)$/i.test(f)).sort();
const sql = postgres(process.env.DATABASE_URL, { max: 1, prepare: false });

const rows = await sql`SELECT id, path FROM demo_media WHERE path LIKE 'public:demo-posters/%'`;
const gone = rows.filter((r) => !files.includes(r.path.slice("public:demo-posters/".length)));
if (gone.length) await sql`DELETE FROM demo_media WHERE id IN ${sql(gone.map((r) => r.id))}`;

const have = new Set(rows.map((r) => r.path));
const count = {};
let added = 0;
const t0 = Date.now();
for (const [i, f] of files.entries()) {
  const [, industry, title] = RULES.find(([re]) => re.test(f)) || [null, "general"];
  count[industry] = (count[industry] || 0) + 1;
  const path = `public:demo-posters/${f}`;
  const name = title || `${LABEL[industry]} poster ${count[industry]}`;
  if (have.has(path)) { await sql`UPDATE demo_media SET industry = ${industry}, title = ${name} WHERE path = ${path}`; continue; }
  const size = fs.statSync(new URL(f, dir)).size;
  await sql`INSERT INTO demo_media (id, title, industry, kind, path, mime, size, resource, link, created_at)
    VALUES (${"dm_" + crypto.randomUUID().replace(/-/g, "").slice(0, 20)}, ${name}, ${industry}, 'image', ${path}, ${f.endsWith(".png") ? "image/png" : "image/jpeg"}, ${size}, 'poster', '', ${new Date(t0 - i * 1000).toISOString()})`;
  added++;
}
// Sample-website links follow the new business types.
for (const [slug, industry] of [["cafe", "cafe"], ["furniture", "furniture"], ["home-interiors", "furniture"], ["health-clinic", "healthcare"]])
  await sql`UPDATE demo_media SET industry = ${industry} WHERE kind = 'link' AND link LIKE ${"%/sample-websites/" + slug + "/%"}`;

// Hand-written sample websites (public/sample-websites/<slug>/index.html): add the link once.
let linksAdded = 0;
for (const [slug, title, industry] of [
  ["jewellery", "Swarnika Fine Jewellery · Jewellery", "jewellery"],
  ["school", "Brightwings School · School", "education"],
  ["fitness", "Forge Fitness Club · Gym & fitness", "gym"],
]) {
  const link = `https://yarnaveen.github.io/ViblyAiAgent/sample-websites/${slug}/`;
  const [row] = await sql`SELECT id FROM demo_media WHERE kind = 'link' AND link = ${link}`;
  if (row) continue;
  await sql`INSERT INTO demo_media (id, title, industry, kind, path, mime, size, resource, link, created_at)
    VALUES (${"dm_" + crypto.randomUUID().replace(/-/g, "").slice(0, 20)}, ${title}, ${industry}, 'link', '', 'text/uri-list', 0, 'website', ${link}, ${new Date().toISOString()})`;
  linksAdded++;
}

// AI-generated videos saved as public/demo-videos/<type>-<n>.mp4 (e.g. cafe-1.mp4).
const vdir = new URL("../public/demo-videos/", import.meta.url);
const videos = fs.existsSync(vdir) ? fs.readdirSync(vdir).filter((f) => /\.mp4$/i.test(f)).sort() : [];
let videosAdded = 0;
for (const f of videos) {
  // "salon-men-2.mp4" → salon; "real_estate-1.mp4" → real_estate; anything else → general.
  const lower = f.toLowerCase();
  const type = Object.keys(LABEL).sort((a, b) => b.length - a.length).find((k) => lower.startsWith(k)) || "general";
  const detail = lower.slice(type === "general" ? 0 : type.length).replace(/\.mp4$/, "").replace(/[-_]+/g, " ").replace(/\d+/g, "").trim();
  const path = `public:demo-videos/${f}`;
  const [row] = await sql`SELECT id FROM demo_media WHERE path = ${path}`;
  if (row) continue;
  await sql`INSERT INTO demo_media (id, title, industry, kind, path, mime, size, resource, link, created_at)
    VALUES (${"dm_" + crypto.randomUUID().replace(/-/g, "").slice(0, 20)}, ${`${LABEL[type]}${detail ? ` (${detail})` : ""} video · AI-generated`}, ${type}, 'video', ${path}, 'video/mp4', ${fs.statSync(new URL(f, vdir)).size}, 'video', '', ${new Date().toISOString()})`;
  videosAdded++;
}

console.log({ removedOldEntries: gone.length, added, byType: count, videosAdded, linksAdded });
await sql.end();
