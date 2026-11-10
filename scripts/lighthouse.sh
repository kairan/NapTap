#!/usr/bin/env bash
# Lighthouse CI on the production build of `/` (mobile preset, 3 runs, median per category; 1 run in CI).
# Budgets live in lighthouserc.json. Run it with `pnpm run lighthouse`.
# Builds first, so a local run measures the current source and not an old `.next`. CI builds
# once in `pnpm run check` and sets LIGHTHOUSE_REUSE_BUILD (as Playwright does with E2E_REUSE_BUILD).
# CI also sets LIGHTHOUSE_SHARED_RUNNER: see the end of this file.
set -euo pipefail

cd "$(dirname "$0")/.."

# Use the Chromium Playwright installed instead of asking for a second browser.
if [ -z "${CHROME_PATH:-}" ]; then
  CHROME_PATH=$(node -e "process.stdout.write(require('@playwright/test').chromium.executablePath())")
  export CHROME_PATH
fi

[ -n "${LIGHTHOUSE_REUSE_BUILD:-}" ] || pnpm run build

if [ -z "${LIGHTHOUSE_SHARED_RUNNER:-}" ]; then
  pnpm exec lhci autorun
  exit
fi

# On a GitHub runner the performance of an unchanged `/` has scored 0.76 and 0.84 against the 0.85
# budget, and a run that fails to load (CHROME_INTERSTITIAL_ERROR) fails the step whatever the
# median. The budget holds where it is steady: the merge gate runs this script with the variable
# unset, on the machine that merges. After the merge, CI only warns on performance, and collects
# once more when a run fails to load; the assertions run once, on one set of runs, so a score that
# fails accessibility or best practices still fails it. One run, not three: the median is there for
# performance, which only warns here; accessibility and best practices score the same page the same. The config is derived here, not kept as a
# second file: lhci's autorun reads the URL before it applies `extends`.
rc_dir=$(mktemp -d)
trap 'rm -rf "$rc_dir"' EXIT
rc="$rc_dir/lighthouserc.json"
node -e '
  const rc = require("./lighthouserc.json");
  rc.ci.assert.assertions["categories:performance"][0] = "warn";
  rc.ci.collect.numberOfRuns = 1;
  process.stdout.write(JSON.stringify(rc));
' > "$rc"
pnpm exec lhci collect --config="$rc" || pnpm exec lhci collect --config="$rc"
status=0
pnpm exec lhci assert --config="$rc" || status=$?
# As in autorun, reports that cannot be written are a warning, not a failed step.
pnpm exec lhci upload --config="$rc" || echo "warning: lhci could not write the Lighthouse reports" >&2
exit "$status"
