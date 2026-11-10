import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { test } from "vitest";

// `pnpm run check` skips work it has already done or that CI keeps between runs. Each skip is safe
// only where it is: moved or copied elsewhere, it lets a broken tree pass.

const check = readFileSync("scripts/check.sh", "utf8");
const ci = readFileSync(".github/workflows/ci.yml", "utf8");

test("the build skips its type check only in check.sh, after tsc ran", () => {
  const config = readFileSync("next.config.ts", "utf8");
  assert.match(config, /ignoreBuildErrors: process\.env\.NAPTAP_TYPECHECKED === "1"/);

  const typecheck = check.indexOf("\npnpm run typecheck\n");
  const build = check.indexOf("\nNAPTAP_TYPECHECKED=1 pnpm run build\n");
  assert.ok(typecheck > 0 && build > typecheck, "check.sh sets NAPTAP_TYPECHECKED on the build after the typecheck");
  assert.match(check, /^set -euo pipefail$/m, "a failed typecheck must stop check.sh before the build");

  const setters = execFileSync("git", ["grep", "-l", "NAPTAP_TYPECHECKED=", "--", ":!src/guards"], {
    encoding: "utf8",
  }).trim();
  assert.equal(setters, "scripts/check.sh", "only check.sh may tell the build that tsc already ran");
});

test("lint keeps a cache only in CI, under a key that holds the config and the custom rules", () => {
  const cached = check.split("\n").filter((line) => line.includes("--cache"));
  assert.equal(cached.length, 1);
  const lines = check.split("\n");
  const at = lines.indexOf(cached[0]);
  assert.match(lines[at - 1], /^if \[ -n "\$\{CI:-\}" \]; then$/, "the cached lint runs in CI only");

  const step = ci.split(/\n\s*- name: /).find((s) => s.includes("path: .eslintcache"));
  assert.ok(step, "CI restores .eslintcache");
  for (const input of ["pnpm-lock.yaml", "eslint.config.mjs", "eslint-rules/**"]) {
    assert.ok(step.includes(`'${input}'`), `the ESLint cache key must change with ${input}`);
  }
});
