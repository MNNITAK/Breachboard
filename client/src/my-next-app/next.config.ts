import path from "node:path";
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Pin the workspace root to this app. Stray lockfiles in parent folders
  // otherwise make Next.js guess the wrong root.
  turbopack: {
    root: path.resolve(__dirname),
  },
  outputFileTracingRoot: path.resolve(__dirname),
  poweredByHeader: false,
  // Self-contained server bundle for the Docker image (.next/standalone).
  // Vercel builds its own output, so the option is left off there.
  output: process.env.VERCEL ? undefined : "standalone",
  async rewrites() {
    // RFC 9116 location, served by app/api/security-txt (lib/securityTxt.ts).
    return [{ source: "/.well-known/security.txt", destination: "/api/security-txt" }];
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
        ],
      },
    ];
  },
};

export default nextConfig;
