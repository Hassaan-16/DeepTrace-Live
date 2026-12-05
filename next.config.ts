import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  transpilePackages: ["react-leaflet", "@react-leaflet/core"],
};

export default nextConfig;
