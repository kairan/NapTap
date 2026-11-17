import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "vitest";
import { LOCAL_SHARE } from "@/time-limit.mts";

// The local gate gives a test less time than CI does (src/time-limit.mts), so one near CI's limit
// fails before it merges instead of on main's backstop (#193). That holds only while every limit
// goes through timeLimit() and nothing local passes itself off as GitHub Actions.

// The files on disk, not `git ls-files`: the pre-push hook checks a commit in a temporary
// worktree with the pusher's GIT_DIR still set, and git would list the other checkout.
const TESTS = (readdirSync("src", { recursive: true }) as string[])
  .map((path) => join("src", path).split("\\").join("/"))
  .filter((path) => /\.test\.(ts|tsx)$|setup\.(ts|tsx)$/.test(path))
  .filter((path) => path !== "src/guards/time-limit.test.ts"); // its examples are bare on purpose

// `{ timeout: 60_000 }`, `vi.setConfig({ testTimeout: 1_000 })`, `}, 60_000);` closing a test or
// hook, and `test("…", () => …, 60_000);` on one line. A named constant (`SIXTY_SECONDS`) is as
// bare as the number it holds. After `timeout:` anything but timeLimit(…) is refused; as the last
// argument, a number or a constant is (any name would also catch `}, fake.timers);`).
const BARE = String.raw`(\d[\d_]*|[A-Z][A-Z\d_]*)`;
const BARE_LIMIT = [
  /\b(timeout|testTimeout|hookTimeout)\s*:\s*(?!timeLimit\()\S/,
  new RegExp(String.raw`^\s*\}\s*,\s*${BARE}\s*\);?\s*$`),
  new RegExp(String.raw`^\s*(test|it|describe|beforeAll|beforeEach|afterAll|afterEach)\b.*,\s*${BARE}\s*\);?\s*$`),
];
const bare = (line: string) => BARE_LIMIT.some((pattern) => pattern.test(line));

test("the pattern sees a bare limit in each place Vitest takes one, and lets timeLimit() through", () => {
  for (const line of [
    'describe("x", { timeout: 60_000 }, () => {',
    "  vi.setConfig({ testTimeout: 1000 });",
    "}, 60_000);",
    'test("x", async () => {}, 9000);',
    'describe("x", { timeout: SIXTY_SECONDS }, () => {',
    "}, SIXTY_SECONDS);",
  ]) {
    assert.ok(bare(line), line);
  }
  for (const line of [
    'describe("x", { timeout: timeLimit(60_000) }, () => {',
    "}, timeLimit(60_000));",
    "  await fake.advance(60_000);",
    "}, fake.timers);",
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

test("the limit follows GitHub Actions, not CI, and nothing local claims to be it", () => {
  // CI is set on many dev machines (Codespaces, agent images, `CI=1 git push`), and the gate sets
  // CI=1 for Playwright. Only the runner sets GITHUB_ACTIONS.
  const rule = readFileSync("src/time-limit.mts", "utf8");
  assert.match(rule, /process\.env\.GITHUB_ACTIONS === "true" \? ciMs/);
  assert.doesNotMatch(rule, /process\.env\.CI\b/);
  for (const path of ["scripts/check.sh", "scripts/pre-push-gate.sh", "scripts/merge-gate.sh", "scripts/merge-pr.sh", ".husky/pre-push"]) {
    assert.doesNotMatch(readFileSync(path, "utf8"), /GITHUB_ACTIONS=/, `${path} sets GITHUB_ACTIONS`);
  }
});
