// Registers the videos in vendor-outreach/public as demo media (referenced in place, not copied).
import { DatabaseSync } from "node:sqlite";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";

const root = process.argv[2] || process.cwd();
const db = new DatabaseSync(path.join(process.env.DATA_DIR || path.join(root, "data"), "outreach.db"));
const V = [
  ["1019-142621240_medium.mp4", "Fresh fruit bowl", "restaurant"],
  ["108420-680178323_medium.mp4", "Desert dunes", "general"],
  ["11289-229221023_medium.mp4", "Trying on rings", "jewellery"],
  ["115059-703067865_medium.mp4", "Cartoon cookie treat", "restaurant"],
  ["12730387_1080_1920_30fps.mp4", "Bridal jewellery look", "jewellery"],
  ["146084-788409994_medium.mp4", "Ancient temple scene", "general"],
  ["171179-844787962_medium.mp4", "Red gown night shoot", "fashion"],
  ["17129963_2160_3840_30fps.mp4", "Saree store with gold jewellery", "fashion"],
  ["172350-847185398_medium.mp4", "City at night, aerial", "real_estate"],
  ["17274976_4096_2160_25fps.mp4", "Bridal bangles and henna", "jewellery"],
  ["200090-911915552_medium.mp4", "Cosy candlelit interior", "real_estate"],
  ["200260-912384743_medium.mp4", "Cafe counter at night", "restaurant"],
  ["204993-926015641_medium.mp4", "Animated girl with headphones", "general"],
  ["218309_medium.mp4", "Glowing mushroom", "general"],
  ["219228_medium.mp4", "Engagement ring close-up", "jewellery"],
  ["227128_medium.mp4", "Salmon salad plate", "restaurant"],
  ["2339-157269920_medium.mp4", "Cafe table with tea", "restaurant"],
  ["243907_medium.mp4", "Snowy cabin at night", "general"],
  ["263191_medium.mp4", "Krishna animation", "general"],
  ["309733_medium.mp4", "Festive diya with jewellery", "jewellery"],
  ["317577_medium.mp4", "Diamond rings", "jewellery"],
  ["331003_medium.mp4", "Fitness pose on pink", "gym"],
  ["339375_medium.mp4", "Skincare cream model", "salon"],
  ["3501-171376186_medium.mp4", "Bracelet on hand", "jewellery"],
  ["350724_medium.mp4", "Galaxy swirl", "general"],
  ["363708_medium.mp4", "Animated ramen bowl", "restaurant"],
  ["381247_medium.mp4", "Flame-grilled burgers", "restaurant"],
  ["381248_medium.mp4", "Sizzling bacon", "restaurant"],
  ["381733_medium.mp4", "Saree by the river at sunset", "fashion"],
  ["381735_medium.mp4", "Golden gown with leopards", "fashion"],
  ["54926-483011907_medium.mp4", "Jewellery box reveal", "jewellery"],
  ["8371251-uhd_2160_4096_25fps.mp4", "Knitwear outfit", "fashion"],
  ["8478619-uhd_2160_3840_24fps.mp4", "Tailored suits", "fashion"],
  ["8738298-uhd_2160_3840_25fps.mp4", "White coat street style", "fashion"],
  ["91757-636709171_medium.mp4", "Mountain under the stars", "general"],
  ["9344-219250445_medium.mp4", "Flowing red silk", "fashion"],
];
let added = 0, skipped = 0, missing = 0;
const base = Date.now();
V.forEach(([file, title, industry], i) => {
  const abs = path.join(root, "public", file);
  if (!fs.existsSync(abs)) { missing++; return; }
  const rel = "public:" + file;
  if (db.prepare("SELECT id FROM demo_media WHERE path = ?").get(rel)) { skipped++; return; }
  db.prepare("INSERT INTO demo_media (id, title, industry, kind, path, mime, size, created_at) VALUES (?, ?, ?, 'video', ?, 'video/mp4', ?, ?)")
    .run("dm_" + crypto.randomUUID().replace(/-/g, "").slice(0, 20), title, industry, rel, fs.statSync(abs).size, new Date(base - i * 1000).toISOString());
  added++;
});
console.log({ added, skipped, missing });
console.log(db.prepare("SELECT industry, COUNT(*) n FROM demo_media GROUP BY industry ORDER BY n DESC").all());
