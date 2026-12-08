import type { NextConfig } from "next";

// STATIC_EXPORT=1 builds the browser-only web preview for GitHub Pages (see scripts/build-pages.mjs).
const staticExport = process.env.STATIC_EXPORT === "1";
const basePath = process.env.NEXT_PUBLIC_BASE_PATH || "";

const nextConfig: NextConfig = {
  ...(staticExport ? { output: "export" as const, trailingSlash: true, images: { unoptimized: true }, ...(basePath ? { basePath } : {}) } : {}),
  // Pages in this app are client-rendered dashboards backed by dynamic API routes,
  // so Cache Components / partial prerendering are not used.
  cacheComponents: false,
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
