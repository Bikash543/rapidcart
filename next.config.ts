import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Vercel runs route handlers, while self-hosted Next uses server.mjs.
  env: {
    NEXT_PUBLIC_TRACKING_PATH: process.env.VERCEL === "1" ? "/api/store/live" : "/live-delivery",
  },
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
