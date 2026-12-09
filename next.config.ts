import type { NextConfig } from "next";

// STATIC_EXPORT=1 builds the browser-only web preview for GitHub Pages (see scripts/build-pages.mjs).
const staticExport = process.env.STATIC_EXPORT === "1";
const basePath = process.env.NEXT_PUBLIC_BASE_PATH || "";

const nextConfig: NextConfig = {
  ...(staticExport ? { output: "export" as const, trailingSlash: true, images: { unoptimized: true }, ...(basePath ? { basePath } : {}) } : {}),
  // Pages in this app are client-rendered dashboards backed by dynamic API routes,
  // so Cache Components / partial prerendering are not used.
  cacheComponents: false,
  // The 7 static sample websites live in public/sample-websites (one index.html per folder).
  // Next serves public files only by exact name, so map folder URLs to their index.html.
  ...(staticExport ? {} : {
    async rewrites() {
      return [
        { source: "/sample-websites", destination: "/sample-websites/index.html" },
        { source: "/sample-websites/:site(cafe|fashion|furniture|health-clinic|home-interiors|portfolio|restaurant)", destination: "/sample-websites/:site/index.html" },
      ];
    },
  }),
  // SKIP_BUILD_TYPECHECK=1 (Render's free plan, 512 MB) skips the memory-heavy type check during
  // the build; CI runs `npm run typecheck` on every push instead.
  ...(process.env.SKIP_BUILD_TYPECHECK === "1" ? { typescript: { ignoreBuildErrors: true } } : {}),
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  experimental: {
    serverActions: { bodySizeLimit: "50mb" },
  },
};

export default nextConfig;
