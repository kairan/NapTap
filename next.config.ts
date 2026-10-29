import type { NextConfig } from "next";
import { daybookRedirects } from "./src/lib/daybook-redirects";

const nextConfig: NextConfig = {
  // Lets a phone or laptop on the tailnet or the home Wi-Fi load the dev server.
  allowedDevOrigins: ["*.tail491258.ts.net", "192.168.1.*"],
  async redirects() {
    return daybookRedirects;
  },
  // The sign-in page carries the login token in its URL: keep it out of Referer and caches.
  async headers() {
    return [
      {
        source: "/entrar",
        headers: [
          { key: "Referrer-Policy", value: "no-referrer" },
          { key: "Cache-Control", value: "no-store" },
        ],
      },
    ];
  },
};

export default nextConfig;
