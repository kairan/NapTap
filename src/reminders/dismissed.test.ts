import assert from "node:assert/strict";
import { describe, test } from "vitest";
import {
  DISMISSED_KEEP_MS,
  isDismissed,
  parseDismissed,
  pruneDismissed,
  serializeDismissed,
  type DismissedMap,
} from "./dismissed-list.ts";

describe("dismissed reminders list", () => {
  test("matches only the exact due instant and expires after DISMISSED_KEEP_MS from dismissal", () => {
    const dueAt = 1_000_000;
    const dismissedAt = 5_000_000;
    const map: DismissedMap = new Map([["sleep", { dueAtMs: dueAt, dismissedAtMs: dismissedAt }]]);

    assert.equal(isDismissed(map, "sleep", dueAt, dismissedAt + 60_000), true);
    // An earlier due instant revealed after deleting/editing the latest entry is NOT dismissed.
    assert.equal(isDismissed(map, "sleep", dueAt - 60_000, dismissedAt + 60_000), false);
    // A newer due instant is NOT dismissed.
    assert.equal(isDismissed(map, "sleep", dueAt + 60_000, dismissedAt + 60_000), false);
    assert.equal(isDismissed(map, "breast", dueAt, dismissedAt + 60_000), false);

    // Expires 48h after dismissal even in memory (aligned with reload).
    assert.equal(isDismissed(map, "sleep", dueAt, dismissedAt + DISMISSED_KEEP_MS), true);
    assert.equal(isDismissed(map, "sleep", dueAt, dismissedAt + DISMISSED_KEEP_MS + 1), false);
  });

  test("prunes by dismissedAtMs rather than dueAtMs, so a long-overdue reminder stays dismissed for 48h", () => {
    const now = 10_000_000_000;
    const overdueDueAt = now - 60 * 3_600_000; // 60h overdue
    const recentlyDismissed = now - 60_000; // dismissed 1min ago
    const oldDismissed = now - DISMISSED_KEEP_MS - 1;
    const raw = JSON.stringify([
      ["sleep", overdueDueAt, recentlyDismissed],
      ["medicine", now - 3_600_000, oldDismissed],
      ["legacy", now - 60_000],
      ["bad", "nope", recentlyDismissed],
      [123, overdueDueAt, recentlyDismissed],
    ]);
    const parsed = parseDismissed(raw, now);
    assert.deepEqual(
      [...parsed.entries()],
      [["sleep", { dueAtMs: overdueDueAt, dismissedAtMs: recentlyDismissed }]],
    );
    assert.equal(parseDismissed("{broken", now).size, 0);

    const roundTrip = parseDismissed(serializeDismissed(parsed), now);
    assert.deepEqual([...roundTrip.entries()], [...parsed.entries()]);
    assert.equal(pruneDismissed(parsed, recentlyDismissed + DISMISSED_KEEP_MS + 1).size, 0);
  });
});
