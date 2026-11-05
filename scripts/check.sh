#!/usr/bin/env bash
# The quality gate: lint, typecheck, tests and build, in that order.
# Stops at the first failure. Run it with `pnpm run check`.
set -euo pipefail

cd "$(dirname "$0")/.."

step() {
  printf '\n==> check: %s\n' "$1"
}

step "lint"
pnpm run lint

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

step "build"
pnpm run build

printf '\n==> check: all steps passed\n'
