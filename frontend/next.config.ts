import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  async rewrites() {
    const backend = (process.env.BACKEND_URL ?? "http://127.0.0.1:3001").replace(/\/$/, "");
    return ["tasks", "auth", "groups", "disciplines", "quizzes"].map((route) => ({ source: `/api/${route}/:path*`, destination: `${backend}/api/${route}/:path*` }));
  },
};

export default nextConfig;
