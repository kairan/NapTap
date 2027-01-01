import type { NextConfig } from "next";
import { skyRedirects } from "./src/app/sky-redirects";

const nextConfig: NextConfig = {
  // Written into the app and into /version at build, so an open app can tell a new deployment
  // (ADR 0014). The deployment and not the commit: a redeploy with another flag is a new app too.
  env: { NAPTAP_VERSION: process.env.VERCEL_DEPLOYMENT_ID ?? "" },
  // `pnpm run check` runs tsc on the whole project just before it builds, and sets this so the
  // build does not type-check a second time. Every other build (Vercel, the merge gate's and
  // Playwright's own, a developer's) still checks.
  typescript: { ignoreBuildErrors: process.env.NAPTAP_TYPECHECKED === "1" },
  // Lets a phone or laptop on the tailnet or the home Wi-Fi load the dev server.
  allowedDevOrigins: ["*.tail491258.ts.net", "192.168.1.*"],
  async redirects() {
    return skyRedirects;
  },
  async headers() {
    return [
      // The browser checks the service worker for an update on each visit; a cached copy would
      // keep an old one for as long as the cache said.
      {
        source: "/sw.js",
        headers: [{ key: "Cache-Control", value: "no-cache" }],
      },
    ];
  },
};

export default nextConfig;
