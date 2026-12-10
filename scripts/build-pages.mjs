/**
 * Builds the browser-only web preview for GitHub Pages: https://yarnaveen.github.io/ViblyAiAgent/
 *
 * GitHub Pages cannot run the server, so the preview is a static export of the same UI with an
 * in-browser demo backend (src/demo/backend.ts) answering from recorded sample data
 * (src/demo/fixtures.json, made by scripts/record-demo.mjs). Server-only parts are left out.
 *
 *   node scripts/build-pages.mjs              -> builds in a temporary copy, output in ./out-pages
 *   node scripts/build-pages.mjs --in-place   -> CI: builds the checkout itself (it is thrown away)
 * Env: PAGES_BASE (default /ViblyAiAgent)
 */
import fs from "node:fs";
import path from "node:path";
import { execSync } from "node:child_process";

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1")), "..");
const inPlace = process.argv.includes("--in-place");
const base = (process.env.PAGES_BASE || "/ViblyAiAgent").replace(/\/$/, "");
const SKIP = new Set(["node_modules", ".next", ".git", "data", "out", "out-pages", ".pages-build", ".env.local", ".env"]);

let dir = root;
if (!inPlace) {
  // The copy lives inside the project so it resolves the project's node_modules.
  dir = path.join(root, ".pages-build");
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir);
  for (const entry of fs.readdirSync(root)) if (!SKIP.has(entry) && entry !== "package-lock.json") fs.cpSync(path.join(root, entry), path.join(dir, entry), { recursive: true });
}
const rm = (p) => fs.rmSync(path.join(dir, p), { recursive: true, force: true });

// Server-only parts are not part of the static preview.
for (const p of ["src/app/api", "src/proxy.ts", "src/middleware.ts", "src/instrumentation.ts", "src/app/join", "src/app/s", "src/app/u", "src/app/reset", "tests", "vitest.config.ts"]) rm(p);

// Turn on the in-browser backend.
fs.writeFileSync(path.join(dir, "src/demo/boot.tsx"), `"use client";
import { installDemoFetch } from "./backend";

if (typeof window !== "undefined") installDemoFetch();

export function DemoBoot() {
  return <div className="pointer-events-none fixed bottom-3 left-1/2 z-[60] -translate-x-1/2 rounded-[10px] bg-[#0f1b2d]/85 px-3 py-1.5 text-[11.5px] text-white shadow-lg backdrop-blur">Web preview · sample data</div>;
}
`);
// The root page sends visitors to the Overview.
fs.writeFileSync(path.join(dir, "src/app/page.tsx"), `"use client";
import { useRouter } from "next/navigation";
import { useEffect } from "react";

export default function Home() {
  const router = useRouter();
  useEffect(() => { router.replace("/overview"); }, [router]);
  return null;
}
`);

execSync("npx next build", {
  cwd: dir, stdio: "inherit",
  env: { ...process.env, STATIC_EXPORT: "1", NEXT_PUBLIC_BASE_PATH: base, NEXT_TELEMETRY_DISABLED: "1" },
});

const out = path.join(dir, "out");
fs.writeFileSync(path.join(out, ".nojekyll"), "");

// The 7 sample websites (public/sample-websites) were exported to live at /sample-websites/. On
// Pages everything sits under the repo path, so point their scripts, styles and links there.
const samples = path.join(out, "sample-websites");
if (base && fs.existsSync(samples)) {
  const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]));
  let changed = 0;
  for (const f of walk(samples)) {
    if (!/\.(html|txt|js|css|json|svg)$/i.test(f)) continue;
    const text = fs.readFileSync(f, "utf8");
    // Only bare "/sample-websites" (not already prefixed, not inside another URL path).
    const next = text.replace(/(?<![\w./-])\/sample-websites(?=[/"'`\s)?#]|$)/g, `${base}/sample-websites`);
    if (next !== text) { fs.writeFileSync(f, next); changed++; }
  }
  console.log(`Sample websites: re-based ${changed} files to ${base}/sample-websites/`);
}
// GitHub Pages shows 404.html for unknown paths: send visitors to the app.
fs.writeFileSync(path.join(out, "404.html"), `<!doctype html><meta charset="utf-8"><title>Vibly</title><script>location.replace(${JSON.stringify(base + "/")});</script>`);
if (!inPlace) {
  const dest = path.join(root, "out-pages");
  fs.rmSync(dest, { recursive: true, force: true });
  fs.cpSync(out, dest, { recursive: true });
  fs.rmSync(dir, { recursive: true, force: true });
  console.log(`\nWeb preview ready in ${dest} (base ${base}/)`);
} else {
  console.log(`\nWeb preview ready in ${out} (base ${base}/)`);
}
