import type { NextConfig } from "next";

const nextConfig: NextConfig = {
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
