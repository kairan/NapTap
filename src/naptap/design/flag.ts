// The /design board is a developer's page: on in development, off in a production build unless
// it is built with NEXT_PUBLIC_DESIGN_PAGE=1 (a preview deploy that wants it).
export function designPageEnabled(): boolean {
  return process.env.NODE_ENV !== "production" || process.env.NEXT_PUBLIC_DESIGN_PAGE === "1";
}
