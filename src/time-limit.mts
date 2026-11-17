// How long a test or hook may run before Vitest fails it, given as CI's limit.
//
// CI's runner takes about twice as long as a dev machine: the first type-aware lint took 3.4 s
// here and about 7 s there (#193). A test that needs most of CI's limit therefore passes the
// local gate and fails main's backstop. Outside CI a test gets 40% of the limit (half for the
// speed, the rest as margin), so what passes here has room on CI.
//
// "CI" here is GitHub Actions (GITHUB_ACTIONS=true), not the CI variable: Codespaces, agent
// images and a stray `CI=1 git push` set CI on a dev machine too, and would get CI's limits.
// Every local run therefore gets the same rule: `pnpm run check` from the pre-push hook, from the
// merge gate and by hand, so the "check passed" marker they share (`gate-passed/<tree>`) means one
// thing.
// Every limit goes through this function, the defaults in vitest.config.mts and a test's own:
// src/guards/time-limit.test.ts refuses a bare number.
export const LOCAL_SHARE = 0.4;

export function timeLimit(ciMs: number): number {
  return process.env.GITHUB_ACTIONS === "true" ? ciMs : Math.round(ciMs * LOCAL_SHARE);
}
