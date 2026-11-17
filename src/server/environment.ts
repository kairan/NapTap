import "server-only";

// Fail closed in production (AGENTS.md): the one place server code reads NODE_ENV, so a check
// for "is this production" is never spelled two ways. A Vercel Preview is production here too.

/** True on a production build: Vercel Production and every Preview. */
export function isProduction(): boolean {
  return process.env.NODE_ENV === "production";
}

/**
 * A development stand-in (the JSON file store) where the real thing is not configured. Outside
 * production it is built; in production it throws, because a stand-in there loses data while
 * looking like it works.
 */
export function devFallback<T>(name: string, why: string, make: () => T): T {
  if (isProduction()) throw new Error(`${name} is required in production: ${why}`);
  return make();
}
