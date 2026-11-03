#!/usr/bin/env bash
# Lighthouse CI on the production build of `/` (mobile preset, 3 runs, median per category).
# Budgets live in lighthouserc.json. Run it with `npm run lighthouse`.
# Reuses the build that `npm run check` made; builds only when there is none.
set -euo pipefail

cd "$(dirname "$0")/.."

# Use the Chromium Playwright installed instead of asking for a second browser.
if [ -z "${CHROME_PATH:-}" ]; then
  CHROME_PATH=$(node -e "process.stdout.write(require('@playwright/test').chromium.executablePath())")
  export CHROME_PATH
fi

[ -f .next/BUILD_ID ] || npm run build

npx lhci autorun
