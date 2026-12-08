import assert from "node:assert/strict";
import { describe, test } from "vitest";
import { isDismissed, parseDismissed, serializeDismissed, type DismissedMap } from "./dismissed-list.ts";

describe("dismissed reminders list", () => {
  test("matches only the exact due instant and stays dismissed until the next due instant", () => {
    const dueAt = 1_000_000;
    const map: DismissedMap = new Map([["sleep", dueAt]]);

    assert.equal(isDismissed(map, "sleep", dueAt), true);
    // An earlier due instant revealed after deleting/editing the latest entry is NOT dismissed.
    assert.equal(isDismissed(map, "sleep", dueAt - 60_000), false);
    // A newer due instant is NOT dismissed.
    assert.equal(isDismissed(map, "sleep", dueAt + 60_000), false);
    assert.equal(isDismissed(map, "breast", dueAt), false);
  });

  test("parses valid entries without time expiry, drops malformed ones, and round-trips", () => {
    const overdueDueAt = 100_000;
    const raw = JSON.stringify([
      ["sleep", overdueDueAt],
      ["medicine", -1],
      ["bad", "nope"],
      [123, overdueDueAt],
      ["extra", overdueDueAt, 999],
    ]);
    const parsed = parseDismissed(raw);
    assert.deepEqual([...parsed.entries()], [["sleep", overdueDueAt]]);
    assert.equal(parseDismissed("{broken").size, 0);

    const roundTrip = parseDismissed(serializeDismissed(parsed));
    assert.deepEqual([...roundTrip.entries()], [...parsed.entries()]);
  });
});
