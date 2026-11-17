#!/usr/bin/env bash
# The quality gate: lint, typecheck, tests and build, in that order.
# Stops at the first failure. Run it with `pnpm run check`.
#
# Off GitHub Actions the tests get 40% of CI's time limits (src/time-limit.mts): CI's runner is
# about twice as slow, so a test near its limit fails here, before it merges, not on main's
# backstop. The rule reads GITHUB_ACTIONS, not CI (a dev shell may set CI), so the pre-push hook and
# the merge gate, which share one "check passed" marker per tree, hold the same limit
# (src/guards/time-limit.test.ts).
set -euo pipefail

cd "$(dirname "$0")/.."

step() {
  printf '\n==> check: %s\n' "$1"
}

step "lint"
# CI keeps ESLint's results between runs (.github/workflows/ci.yml restores .eslintcache under a
# key that holds the config and eslint-rules/). Here there is no such key: ESLint's own check sees
# a config change but not an edit to a rule in eslint-rules/, so a cached pass would hide what the
# edited rule now finds.
if [ -n "${CI:-}" ]; then
  pnpm run lint --cache --cache-strategy content --cache-location .eslintcache
else
  pnpm run lint
fi

step "typecheck"
pnpm run typecheck

# test:safe caps memory with systemd-run; CI and machines without a working user
# service manager use plain vitest. The probe matters: in containers and agent
# sandboxes systemd-run is often installed but has no user bus to talk to.
if [ -z "${CI:-}" ] && command -v systemd-run >/dev/null 2>&1 \
  && systemd-run --user --scope -q true >/dev/null 2>&1; then
  step "tests (memory-capped)"
  pnpm run test:safe
else
  step "tests"
  pnpm run test
fi

# The typecheck above ran tsc on the whole project, so the build skips its own pass
# (next.config.ts reads NAPTAP_TYPECHECKED). Set -e stops before this line when it failed.
step "build"
NAPTAP_TYPECHECKED=1 pnpm run build

printf '\n==> check: all steps passed\n'
