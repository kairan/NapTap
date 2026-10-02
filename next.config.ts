import type { NextConfig } from "next";
import { daybookRedirects } from "./src/lib/daybook-redirects";

const nextConfig: NextConfig = {
  async redirects() {
    return daybookRedirects;
  },
};

export default nextConfig;
