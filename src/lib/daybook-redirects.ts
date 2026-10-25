import type { Redirect } from "next/dist/lib/load-custom-routes";

/**
 * Permanent redirects for old bookmarks: /daybook was the classic app and /sky the redesign,
 * and both are now the home page. Path suffixes are not preserved.
 */
export const daybookRedirects: Redirect[] = [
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
