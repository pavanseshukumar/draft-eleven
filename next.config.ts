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
  // The dataset is read from disk at runtime; make sure it ships with server bundles.
  outputFileTracingIncludes: {
    "/**": ["./data/processed/ipl_dataset.json", "./data/demo/demo_dataset.json"],
  },
};

export default nextConfig;
