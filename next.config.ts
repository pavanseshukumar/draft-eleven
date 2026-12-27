import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  // The datasets are read from disk at runtime; make sure they ship with server bundles.
  outputFileTracingIncludes: {
    "/**": ["./data/processed/*_dataset.json", "./data/demo/demo_dataset.json"],
  },
};

export default nextConfig;
