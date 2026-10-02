import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  async redirects() {
    return [
      {
        source: "/daybook",
        destination: "/",
        permanent: true,
      },
      {
        source: "/daybook/:path*",
        destination: "/",
        permanent: true,
      },
    ];
  },
};

export default nextConfig;
