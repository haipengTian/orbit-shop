import type { NextConfig } from "next";

const backendOrigin =
  process.env.BACKEND_INTERNAL_URL?.replace(/\/$/, "") || "http://127.0.0.1:8080";

const config: NextConfig = {
  reactCompiler: true,
  experimental: {
    // Allow long-running Orbitcard createSubscription / auto-open-card calls (up to 85s) through Next.js rewrites
    proxyTimeout: 120_000,
  },
  async rewrites() {
    return [
      {
        source: "/api/v1/:path*",
        destination: `${backendOrigin}/api/v1/:path*`,
      },
    ];
  },
};

export default config;
