import type { Redirect } from "next/dist/lib/load-custom-routes";

/**
 * A permanent redirect for old bookmarks: /sky was the redesign and is now the home page.
 * Path suffixes are not preserved.
 */
export const skyRedirects: Redirect[] = [
  {
    source: "/sky",
    destination: "/",
    permanent: true,
  },
  {
    source: "/sky/:path*",
    destination: "/",
    permanent: true,
  },
];
