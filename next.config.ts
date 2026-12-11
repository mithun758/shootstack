import type { NextConfig } from "next";

const supabaseHost = process.env.NEXT_PUBLIC_SUPABASE_URL ? new URL(process.env.NEXT_PUBLIC_SUPABASE_URL).hostname : undefined;

const nextConfig: NextConfig = {
  // Performance runs build to their own folder so they never disturb the dev server.
  distDir: process.env.NEXT_DIST_DIR || ".next",
  // ID documents and briefs are up to 5 MB and arrive through server actions.
  experimental: { serverActions: { bodySizeLimit: "6mb" } },
  images: {
    formats: ["image/avif", "image/webp"],
    // Item photos are served from private storage via short-lived signed URLs.
    remotePatterns: supabaseHost ? [{ protocol: "https", hostname: supabaseHost, pathname: "/storage/v1/object/sign/**" }] : [],
  },
};

export default nextConfig;
