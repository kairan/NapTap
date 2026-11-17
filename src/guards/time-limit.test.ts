import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "vitest";
import { LOCAL_SHARE } from "@/time-limit.mts";

// The local gate gives a test less time than CI does (src/time-limit.mts), so one near CI's limit
// fails before it merges instead of on main's backstop (#193). That holds only while every limit
// goes through timeLimit() and nothing local runs the check as CI.

// The files on disk, not `git ls-files`: the pre-push hook checks a commit in a temporary
// worktree with the pusher's GIT_DIR still set, and git would list the other checkout.
const TESTS = (readdirSync("src", { recursive: true }) as string[])
  .map((path) => join("src", path).split("\\").join("/"))
  .filter((path) => /\.test\.(ts|tsx)$|setup\.(ts|tsx)$/.test(path))
  .filter((path) => path !== "src/guards/time-limit.test.ts"); // its examples are bare on purpose

// `{ timeout: 60_000 }`, `vi.setConfig({ testTimeout: 1_000 })`, `}, 60_000);` closing a test or
// hook, and `test("…", () => …, 60_000);` on one line.
const BARE_LIMIT = [
  /\b(timeout|testTimeout|hookTimeout)\s*:\s*\d/,
  /^\s*\}\s*,\s*\d[\d_]*\s*\);?\s*$/,
  /^\s*(test|it|describe|beforeAll|beforeEach|afterAll|afterEach)\b.*,\s*\d[\d_]*\s*\);?\s*$/,
];
const bare = (line: string) => BARE_LIMIT.some((pattern) => pattern.test(line));

test("the pattern sees a bare limit in each place Vitest takes one, and lets timeLimit() through", () => {
  for (const line of [
    'describe("x", { timeout: 60_000 }, () => {',
    "  vi.setConfig({ testTimeout: 1000 });",
    "}, 60_000);",
    'test("x", async () => {}, 9000);',
  ]) {
    assert.ok(bare(line), line);
  }
  for (const line of [
    'describe("x", { timeout: timeLimit(60_000) }, () => {',
    "}, timeLimit(60_000));",
    "  await fake.advance(60_000);",
    "  assert.equal(spanMs(entries, row, at(12).getTime()), 20 * 60_000);",
  ]) {
    assert.ok(!bare(line), line);
  }
});

test("a test or hook sets its own limit through timeLimit(), never as a bare number", () => {
  const offences: string[] = [];
  for (const path of TESTS) {
    readFileSync(path, "utf8")
      .split("\n")
      .forEach((line, index) => {
        if (bare(line)) offences.push(`${path}:${index + 1}: ${line.trim()}`);
      });
  }
  assert.deepEqual(offences, []);
});

test("Vitest's defaults go through timeLimit(), and a local run gets a stricter share of them", () => {
  const config = readFileSync("vitest.config.mts", "utf8");
  assert.match(config, /testTimeout: timeLimit\(5_000\)/);
  assert.match(config, /hookTimeout: timeLimit\(10_000\)/);
  assert.ok(LOCAL_SHARE > 0 && LOCAL_SHARE <= 0.5, "CI's runner is about twice as slow; a local share above half hides that");
});

test("nothing local runs the check as CI, so the pre-push hook and the merge gate hold the same limit", () => {
  for (const path of ["scripts/check.sh", "scripts/pre-push-gate.sh", ".husky/pre-push"]) {
    assert.doesNotMatch(readFileSync(path, "utf8"), /\bCI=|export CI\b/, `${path} sets CI`);
  }
  // The gate sets CI=1 for Playwright only (so it never reuses a server on 43124).
  const gate = readFileSync("scripts/merge-gate.sh", "utf8");
  assert.doesNotMatch(gate, /export CI\b/);
  for (const line of gate.split("\n").filter((l) => /\bCI=/.test(l) && !/^\s*#/.test(l))) {
    assert.match(line, /^\s*CI=1 (E2E_REUSE_BUILD=1 )?pnpm run e2e$/, `merge-gate.sh: ${line.trim()}`);
  }
});
