import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "vitest";

// CI does not run on pull requests; scripts/merge-pr.sh runs scripts/merge-gate.sh on the
// commit it merges. That only holds if the gate runs everything CI runs on main, so a step added
// to ci.yml but not to the gate is a hole in the merge check, and a merge that skips the gate is
// a merge with no check at all.

const ci = readFileSync(".github/workflows/ci.yml", "utf8");
const gate = readFileSync("scripts/merge-gate.sh", "utf8");
const merge = readFileSync("scripts/merge-pr.sh", "utf8");

test("CI runs on pushes to main only", () => {
  const on = ci.slice(ci.indexOf("\non:"), ci.indexOf("\npermissions:"));
  assert.match(on, /push:\s+branches:\s+- main/);
  assert.doesNotMatch(on, /pull_request/, "a pull_request trigger bills every push to every branch");
});

test("every package script CI runs is also run by the merge gate", () => {
  const scripts = [...ci.matchAll(/run: pnpm run ([\w:-]+)/g)].map((m) => m[1]);
  assert.ok(scripts.includes("check") && scripts.includes("e2e"), "CI should run check and e2e");
  for (const name of scripts) {
    assert.match(gate, new RegExp(`pnpm run ${name}\\b`), `merge-gate.sh does not run pnpm run ${name}`);
  }
});

test("merge-pr.sh runs the gate on the head it will merge, and does not wait for PR CI", () => {
  assert.match(merge, /bash scripts\/merge-gate\.sh "\$head_sha"/);
  assert.doesNotMatch(merge, /workflow == "CI"/, "PR CI no longer exists; waiting for it never ends");
});

test("the gate runs the store tests when the branch touches the store, and refuses without a database", () => {
  assert.match(gate, /src\/backup\/server\/\|src\/inbox\/server\/\|src\/reminders\/server\/\|migrations\//);
  assert.match(gate, /pnpm run test:postgres/);
  assert.match(gate, /die "this branch changes the store/);
});

test("the gate reuses a build only when it made one in this run, and never reuses a server on 43124", () => {
  for (const variable of ["E2E_REUSE_BUILD=1", "LIGHTHOUSE_REUSE_BUILD=1"]) {
    const lines = gate.split("\n");
    const at = lines.findIndex((l) => l.includes(variable));
    assert.ok(at > 0, `${variable} is not set anywhere`);
    assert.match(lines[at - 1], /\[ "\$fresh_build" = 1 \]/, `${variable} must follow a fresh_build check`);
  }
  assert.match(gate, /CI=1 E2E_REUSE_BUILD=1 pnpm run e2e/);
  assert.match(gate, /CI=1 pnpm run e2e/, "outside CI, Playwright reuses a server it finds on 43124");
});

test("the gate holds Lighthouse to the strict budget: it unsets the CI runner's softer mode first", () => {
  const unset = gate.indexOf("unset LIGHTHOUSE_SHARED_RUNNER");
  assert.ok(unset > 0, "merge-gate.sh does not unset LIGHTHOUSE_SHARED_RUNNER");
  assert.ok(unset < gate.indexOf("pnpm run lighthouse\n"), "the unset must come before the Lighthouse step");
  assert.doesNotMatch(gate, /LIGHTHOUSE_SHARED_RUNNER=/, "the gate must never set the softer mode");
});

test("merge-pr.sh ends by asking for main's CI run on the merge commit", () => {
  const landed = merge.indexOf("landed on origin/main");
  assert.ok(landed > 0);
  const after = merge.slice(landed);
  assert.match(after, /run_id=\$\(gh run list --workflow ci\.yml --commit "\$merge_sha"/);
  assert.match(after, /echo " {2}gh run watch \$run_id --exit-status"/);
});
