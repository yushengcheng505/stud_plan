import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  async rewrites() {
    const backend = (process.env.BACKEND_URL ?? "http://127.0.0.1:3001").replace(/\/$/, "");
    return [{ source: "/api/tasks/:path*", destination: `${backend}/api/tasks/:path*` }];
  },
};

export default nextConfig;
