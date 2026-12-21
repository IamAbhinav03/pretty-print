import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Every screen here reads per-request data (the role cookie, the queue), so
  // Cache Components' static shell would buy little and cost a Suspense
  // boundary around every read. Plain dynamic rendering instead.
  cacheComponents: false,
  // A self-contained server for the Docker image.
  output: "standalone",
  // three.js examples ship as ESM that the bundler should compile.
  transpilePackages: ["three"],
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
