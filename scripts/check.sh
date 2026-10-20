#!/usr/bin/env bash
# The quality gate: lint, typecheck, tests and build, in that order.
# Stops at the first failure. Run it with `npm run check`.
set -euo pipefail

cd "$(dirname "$0")/.."

step() {
  printf '\n==> check: %s\n' "$1"
}

step "lint"
npm run lint

step "typecheck"
npm run typecheck

# test:safe caps memory with systemd-run; CI and non-systemd machines use plain vitest.
if command -v systemd-run >/dev/null 2>&1 && [ -z "${CI:-}" ]; then
  step "tests (memory-capped)"
  npm run test:safe
else
  step "tests"
  npm run test
fi

step "build"
npm run build

printf '\n==> check: all steps passed\n'
