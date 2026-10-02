import type { Redirect } from "next/dist/lib/load-custom-routes";

/** Permanent redirects for old /daybook bookmarks. Path suffixes are not preserved. */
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
];
