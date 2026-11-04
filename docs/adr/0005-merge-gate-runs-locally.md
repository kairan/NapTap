---
status: accepted
date: 2026-11-04
---

# The merge gate runs on the merging machine; CI runs on main only

**Decision.** A pull request is no longer checked by GitHub Actions. `scripts/merge-pr.sh` runs `scripts/merge-gate.sh` on the PR's head commit, in the checkout that merges it: `npm run check`, `npm run test:postgres` when the branch touches the store, `npm run e2e` and `npm run lighthouse`. It stops at the first failure and merges nothing. CI (`ci.yml`) runs the same steps once per push to `main`, as a backstop.

## Context

The repository is private on the free plan, so Actions minutes are billed, and GitHub cannot block a red merge anyway (`merge-pr.sh` is the only gate). Over 30 days CI ran 527 times (417 on pull requests, 110 on main) for about 2,540 billed minutes. Stacked PRs made it worse: each layer ran CI on every push, 8 to 13 times per branch. A run is billed per job, rounded up to the minute, and a job on a 2-vCPU runner runs the suite about four times slower than a developer machine (the test step alone took ~43 s on two cores against 11 s on six). Faster CI trims seconds; running it fewer times removes minutes.

The pre-push hook (`scripts/pre-push-gate.sh`) already runs `npm run check` on every commit that leaves the machine, so a pull request's commits have passed lint, typecheck, tests and build before CI ever saw them.

## Consequences

- **What is tested is what is merged.** The gate refuses unless the checkout is clean and at the PR head, and `merge-pr.sh` re-reads the head after the gate and refuses if it moved.
- **The gate is trust-based.** `git push --no-verify` and a hand-run `gh pr merge` skip it, as they could skip a red CI on this plan. A red run on `main` is the signal that the gate missed something.
- **A different environment can disagree with CI.** The gate runs on the merging machine's Node version, not the one CI pins (22). The run on `main` is the check for that. Pin the same Node version locally if that bites.
- **Store changes need a test Postgres.** The gate uses `NAPTAP_TEST_DATABASE_URL` or starts `postgres:17` through Docker, and refuses when it has neither. Pull requests that do not touch `src/backup/server`, `src/inbox/server` or `migrations/` skip that step; `main` still runs it.
- **The review label no longer waits for CI.** `agent-review-label.yml` labels a PR when it is opened ready or marked ready. (Removed 2026-11-04 in #142: `/ship` now runs the review locally, in a Cursor child on Grok 4.7, and no PR is labelled.)
- **A guard keeps the two in step.** `src/guards/merge-gate.test.ts` fails if CI runs an npm script the gate does not, if CI gains a `pull_request` trigger, or if `merge-pr.sh` stops calling the gate.
