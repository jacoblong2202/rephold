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
        // Every page: no framing by other sites, no guessing at file types, and only the
        // phone features the app uses (the camera, for scanning food).
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(self), microphone=(), geolocation=(), payment=(), usb=()" },
          {
            key: "Content-Security-Policy",
            value: "frame-ancestors 'none'; base-uri 'self'; object-src 'none'; form-action 'self'",
          },
        ],
      },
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
