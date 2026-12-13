import type { NextConfig } from "next";
import { wgslTurbopackRule } from "@vgpu/wgsl/next";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // Prepare .wgsl shader imports at build time for the painted garden.
  turbopack: { rules: { "*.wgsl": wgslTurbopackRule({ minify: true }) } },
  agentRules: false,
  // Entries are private, so keep action arguments out of the development log.
  logging: { serverFunctions: false },
  headers: async () => [
    {
      source: "/:path*",
      headers: [
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "X-Frame-Options", value: "DENY" },
        { key: "Referrer-Policy", value: "same-origin" },
        { key: "Permissions-Policy", value: "camera=(), geolocation=(), microphone=(self)" },
      ],
    },
    { source: "/g/:token", headers: [{ key: "Referrer-Policy", value: "no-referrer" }, { key: "X-Robots-Tag", value: "noindex, nofollow" }] },
  ],
};

export default nextConfig;
