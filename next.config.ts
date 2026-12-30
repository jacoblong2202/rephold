import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  // Lets a phone on the same Wi-Fi load the dev server by this Mac's address.
  allowedDevOrigins: ["192.168.*.*", "10.*.*.*", "*.local"],
  // The dev badge sits on top of the tab bar on a phone.
  devIndicators: false,
  cacheComponents: true,
  partialPrefetching: true,
  experimental: {
    // Every screen is the same for everyone and holds no one's data, so a phone can keep the
    // ones it has for the day. At the usual five minutes, a tab tapped while the connection
    // was stalled had to wait for its page again and looked dead. In seconds.
    staleTimes: { static: 24 * 60 * 60 },
  },
  async headers() {
    return [
      {
        // The 3D exercise demos. The folder name carries a version, so a file never changes.
        source: "/demos/v1/:path*",
        headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }],
      },
    ];
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
