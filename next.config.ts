import type { NextConfig } from "next";
import { daybookRedirects } from "./src/lib/daybook-redirects";

const nextConfig: NextConfig = {
  // Lets a phone or laptop on the tailnet or the home Wi-Fi load the dev server.
  allowedDevOrigins: ["*.tail491258.ts.net", "192.168.1.*"],
  async redirects() {
    return daybookRedirects;
  },
  // The sign-in page carries the login token in its URL: keep it out of caches, and out of the
  // Referer of any other site. "same-origin" rather than "no-referrer": under no-referrer a browser
  // sends "Origin: null" on the page's form POST, and the same-site check could not fall back to it.
  async headers() {
    return [
      {
        source: "/sign-in",
        headers: [
          { key: "Referrer-Policy", value: "same-origin" },
          { key: "Cache-Control", value: "no-store" },
        ],
      },
    ];
  },
};

export default nextConfig;
