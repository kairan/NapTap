import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "vitest";

// A gate that serves the production build must measure the current source. Reusing `.next`
// because it exists lets an old build pass a change that breaks the page (#130 review). So
// Playwright and Lighthouse build first unless a REUSE variable says the build is fresh, and
// only CI, which builds once in `pnpm run check`, sets it.

const ci = readFileSync(".github/workflows/ci.yml", "utf8");

test("the Lighthouse script builds unless LIGHTHOUSE_REUSE_BUILD is set", () => {
  const script = readFileSync("scripts/lighthouse.sh", "utf8");
  assert.doesNotMatch(script, /\.next\/BUILD_ID/, "do not reuse a build because it exists");
  assert.match(script, /\$\{LIGHTHOUSE_REUSE_BUILD:-\}" \] \|\| pnpm run build/);
});

test("Playwright builds unless E2E_REUSE_BUILD is set", () => {
  const config = readFileSync("playwright.config.ts", "utf8");
  assert.match(config, /process\.env\.E2E_REUSE_BUILD \? "" : "pnpm run build && "/);
});

test("CI sets each REUSE variable on the step that reuses the build", () => {
  for (const [command, variable] of [
    ["pnpm run e2e", "E2E_REUSE_BUILD"],
    ["pnpm run lighthouse", "LIGHTHOUSE_REUSE_BUILD"],
  ]) {
    const step = ci.split(/\n\s*- name: /).find((s) => s.includes(`run: ${command}`));
    assert.ok(step, `no CI step runs ${command}`);
    assert.match(step, new RegExp(`${variable}: "1"`), `${command} step sets ${variable}`);
  }
});
