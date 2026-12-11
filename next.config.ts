import type { NextConfig } from "next";
import pkg from "./package.json";

const supabaseHost = process.env.NEXT_PUBLIC_SUPABASE_URL ? new URL(process.env.NEXT_PUBLIC_SUPABASE_URL).hostname : undefined;

const nextConfig: NextConfig = {
  env: { NEXT_PUBLIC_APP_VERSION: pkg.version },
  // Performance runs build to their own folder so they never disturb the dev server.
  distDir: process.env.NEXT_DIST_DIR || ".next",
  // ID documents and briefs are up to 5 MB and arrive through server actions.
  experimental: { serverActions: { bodySizeLimit: "6mb" } },
  images: {
    formats: ["image/avif", "image/webp"],
    // Item photos are served from private storage via short-lived signed URLs.
    // Condition photos come from private storage via short-lived signed URLs. Catalogue product photos are public, in their own bucket.
    remotePatterns: supabaseHost ? [{ protocol: "https", hostname: supabaseHost, pathname: "/storage/v1/object/sign/**" }, { protocol: "https", hostname: supabaseHost, pathname: "/storage/v1/object/public/gear-public/**" }] : [],
  },
};

export default nextConfig;
