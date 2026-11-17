import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { test } from "vitest";

// Pure core, dumb screens (AGENTS.md, Taste): a screen that parses a time or searches the log is
// making a decision that belongs in domain/, with a test. This is a ratchet: the files that do it
// today are listed, and a new one fails until the decision moves (or is listed with its reason).
// Read from disk, not `git ls-files`, for the reason shape.test.ts gives.
const SCREENS = (readdirSync("src", { recursive: true }) as string[])
  .map((path) => join("src", path).split("\\").join("/"))
  .filter((path) => path.endsWith(".tsx") && !path.endsWith(".test.tsx") && !path.startsWith("src/naptap/design/"));

const PARSES_TIME = /\bDate\.parse\(/;
const SEARCHES_LOG = /\bstore\.entries\.(find|filter|some)\(/;

const PARSES_TIME_TODAY = new Set([
  "src/naptap/logger/breast-form.tsx",
  "src/naptap/today/instant-panels.tsx",
  "src/naptap/today/today-screen.tsx",
]);
const SEARCHES_LOG_TODAY = new Set(["src/naptap/logger/edit-entry-screen.tsx", "src/naptap/shell.tsx"]);

function offenders(pattern: RegExp, allowed: Set<string>): string[] {
  return SCREENS.filter((path) => pattern.test(readFileSync(path, "utf8")) && !allowed.has(path));
}

test("no new screen parses a time: the decision goes in domain/ (R10)", () => {
  assert.deepEqual(offenders(PARSES_TIME, PARSES_TIME_TODAY), []);
});

test("no new screen searches the log: the lookup goes in domain/ (R10)", () => {
  assert.deepEqual(offenders(SEARCHES_LOG, SEARCHES_LOG_TODAY), []);
});

test("the ratchet only tightens: a listed file that stopped doing it comes off the list", () => {
  for (const [pattern, allowed] of [
    [PARSES_TIME, PARSES_TIME_TODAY],
    [SEARCHES_LOG, SEARCHES_LOG_TODAY],
  ] as const) {
    for (const path of allowed) assert.match(readFileSync(path, "utf8"), pattern, path);
  }
});

test("the patterns see what they name", () => {
  assert.match("const ms = Date.parse(entry.at);", PARSES_TIME);
  assert.match("store.entries.some((entry) => entry.id === id)", SEARCHES_LOG);
  assert.doesNotMatch("entries.filter(isRunning)", SEARCHES_LOG);
});
