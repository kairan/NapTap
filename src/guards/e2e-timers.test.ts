import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "vitest";

// A fixed wait in an e2e test is a bet on how fast the runner is. "The button locks while the
// sign-in is in flight" held the request for 1 s with setTimeout and read the page meanwhile;
// on a loaded CI runner the second passed first, the page had navigated, and the test failed on
// main and on a PR with no relevant change. Hold the request on a promise the test releases, or
// wait for a condition (`expect(...).toBe...`, `waitForResponse`), never for a time.
const E2E_DIR = join(__dirname, "..", "..", "e2e");
const FIXED_WAIT = /\bsetTimeout\s*\(|\bwaitForTimeout\s*\(/;

test("e2e tests wait for a condition, never for a fixed time", () => {
  const offences: string[] = [];
  for (const name of readdirSync(E2E_DIR)) {
    if (!name.endsWith(".ts")) continue;
    readFileSync(join(E2E_DIR, name), "utf8")
      .split("\n")
      .forEach((line, index) => {
        if (FIXED_WAIT.test(line)) offences.push(`e2e/${name}:${index + 1}: ${line.trim()}`);
      });
  }
  assert.deepEqual(offences, []);
});
