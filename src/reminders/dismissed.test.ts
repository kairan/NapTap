import assert from "node:assert/strict";
import { describe, test } from "vitest";
import { isDismissed, parseDismissed } from "./dismissed.ts";

describe("dismissed reminders", () => {
  test("treats the dismissed due instant and earlier ones as dismissed, while newer ones reappear", () => {
    const map = new Map([["sleep", 1_000_000]]);
    assert.equal(isDismissed(map, "sleep", 1_000_000), true);
    assert.equal(isDismissed(map, "sleep", 900_000), true);
    assert.equal(isDismissed(map, "sleep", 1_060_000), false);
    assert.equal(isDismissed(map, "breast", 1_000_000), false);
  });

  test("parses valid entries and drops malformed or stale ones past 48h", () => {
    const now = 10_000_000_000;
    const fresh = now - 60_000;
    const stale = now - 49 * 3_600_000;
    const raw = JSON.stringify([
      ["sleep", fresh],
      ["medicine", stale],
      ["bad", "nope"],
      [123, fresh],
    ]);
    const parsed = parseDismissed(raw, now);
    assert.deepEqual([...parsed.entries()], [["sleep", fresh]]);
    assert.equal(parseDismissed("{broken", now).size, 0);
  });
});
