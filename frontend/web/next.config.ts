import type { NextConfig } from "next";

// DUBASH_STATIC=1 builds plain files for S3 + CloudFront (AWS deploy). Tokens
// then come from the call API (NEXT_PUBLIC_TOKEN_URL), so the /api/token route
// handler (route.ts) is left out by limiting page extensions to .tsx.
const staticExport = process.env.DUBASH_STATIC === "1";

const nextConfig: NextConfig = staticExport
  ? {
      output: "export",
      trailingSlash: true,
      pageExtensions: ["tsx"],
      images: { unoptimized: true },
    }
  : {
      output: "standalone",
      serverExternalPackages: ["@livekit/rtc-node", "ws"],
      // Allow `next dev` to serve dev resources when opened through an ngrok tunnel.
      allowedDevOrigins: ["*.ngrok-free.app", "*.ngrok-free.dev", "*.ngrok.app", "*.ngrok.dev"],
    };

export default nextConfig;
