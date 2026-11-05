#!/usr/bin/env bash
# Lighthouse CI on the production build of `/` (mobile preset, 3 runs, median per category).
# Budgets live in lighthouserc.json. Run it with `pnpm run lighthouse`.
# Builds first, so a local run measures the current source and not an old `.next`. CI builds
# once in `pnpm run check` and sets LIGHTHOUSE_REUSE_BUILD (as Playwright does with E2E_REUSE_BUILD).
set -euo pipefail

cd "$(dirname "$0")/.."

# Use the Chromium Playwright installed instead of asking for a second browser.
if [ -z "${CHROME_PATH:-}" ]; then
  CHROME_PATH=$(node -e "process.stdout.write(require('@playwright/test').chromium.executablePath())")
  export CHROME_PATH
fi

[ -n "${LIGHTHOUSE_REUSE_BUILD:-}" ] || pnpm run build

pnpm exec lhci autorun
