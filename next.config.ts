import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  serverExternalPackages: ["@google/genai", "@electric-sql/pglite"],
};

export default nextConfig;
