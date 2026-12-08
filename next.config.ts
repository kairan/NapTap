import type { NextConfig } from "next";
import { skyRedirects } from "./src/app/sky-redirects";

const nextConfig: NextConfig = {
  // `pnpm run check` runs tsc on the whole project just before it builds, and sets this so the
  // build does not type-check a second time. Every other build (Vercel, the merge gate's and
  // Playwright's own, a developer's) still checks.
  typescript: { ignoreBuildErrors: process.env.NAPTAP_TYPECHECKED === "1" },
  // Lets a phone or laptop on the tailnet or the home Wi-Fi load the dev server.
  allowedDevOrigins: ["*.tail491258.ts.net", "192.168.1.*"],
  async redirects() {
    return skyRedirects;
  },
  // The sign-in page carries the login token in its URL: keep it out of caches, and out of the
  // Referer of any other site. "same-origin" rather than "no-referrer": under no-referrer a browser
  // sends "Origin: null" on the page's form POST, and the same-site check could not fall back to it.
  async headers() {
    return [
      // The browser checks the service worker for an update on each visit; a cached copy would
      // keep an old one for as long as the cache said.
      {
        source: "/sw.js",
        headers: [{ key: "Cache-Control", value: "no-cache" }],
      },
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
