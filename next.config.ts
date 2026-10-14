import type { NextConfig } from "next";
import { daybookRedirects } from "./src/lib/daybook-redirects";

const nextConfig: NextConfig = {
  // Lets a phone or laptop on the tailnet load the dev server by its Tailscale name.
  allowedDevOrigins: ["*.tail491258.ts.net"],
  async redirects() {
    return daybookRedirects;
  },
};

export default nextConfig;
