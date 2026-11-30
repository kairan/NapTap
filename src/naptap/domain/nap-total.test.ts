import assert from "node:assert/strict";
import { test } from "vitest";
import { napAllowance, napTotal } from "./nap-total.ts";
import type { LogEntry, SleepKind } from "./types.ts";

const d = (month: number, day: number, hour = 0, minute = 0) => new Date(2026, month, day, hour, minute);

function sleep(
  id: string,
  start: Date,
  end: Date | null,
  sleepKind?: SleepKind,
  pausedMs?: number,
): LogEntry {
  return {
    id,
    kind: "sleep",
    startedAt: start.toISOString(),
    endedAt: end ? end.toISOString() : null,
    ...(sleepKind ? { sleepKind } : {}),
    ...(pausedMs ? { pausedMs } : {}),
    note: "",
  };
}

const MIN = 60_000;

test("adds up today's marked naps and counts them", () => {
  const entries = [
    sleep("a", d(8, 28, 8, 43), d(8, 28, 9, 52), "nap"),
    sleep("b", d(8, 28, 12, 56), d(8, 28, 13, 41), "nap"),
  ];
  assert.deepEqual(napTotal(entries, d(8, 28), d(8, 28, 15)), { count: 2, ms: (69 + 45) * MIN });
});

test("a sleep marked as the night is not a nap, whatever its hour", () => {
  const entries = [sleep("n", d(8, 28, 13, 0), d(8, 28, 14, 0), "night")];
  assert.deepEqual(napTotal(entries, d(8, 28), d(8, 28, 15)), { count: 0, ms: 0 });
});

test("an unmarked sleep is left out, even in the middle of the day", () => {
  const entries = [
    sleep("u", d(8, 28, 13, 0), d(8, 28, 14, 0)),
    sleep("a", d(8, 28, 9, 0), d(8, 28, 9, 30), "nap"),
  ];
  assert.deepEqual(napTotal(entries, d(8, 28), d(8, 28, 15)), { count: 1, ms: 30 * MIN });
});

test("a running nap counts up to now, less its pause", () => {
  const entries = [sleep("r", d(8, 28, 16, 0), null, "nap", 5 * MIN)];
  assert.deepEqual(napTotal(entries, d(8, 28), d(8, 28, 16, 42)), { count: 1, ms: 37 * MIN });
});

test("only the part of a nap on the day counts, and other days' naps are left out", () => {
  const entries = [
    sleep("y", d(8, 27, 13, 0), d(8, 27, 14, 0), "nap"),
    // A nap marked as such across midnight: the day gets the half after it.
    sleep("x", d(8, 27, 23, 30), d(8, 28, 0, 30), "nap"),
  ];
  assert.deepEqual(napTotal(entries, d(8, 28), d(8, 28, 15)), { count: 1, ms: 30 * MIN });
});

test("the day the clocks go back counts a nap by its real length (Europe/Lisbon)", () => {
  // 00:30 to 02:30 on 2026-10-25 holds the repeated hour: three hours of sleep.
  const start = d(9, 25, 0, 30);
  const end = new Date(start.getTime() + 3 * 60 * MIN);
  const entries = [sleep("dst", start, end, "nap")];
  assert.deepEqual(napTotal(entries, d(9, 25), d(9, 25, 12)), { count: 1, ms: 3 * 60 * MIN });
});

// Seven months on 2026-09-28: the reference nap time is 2h30 – 3h30.
const SEVEN_MONTHS = "2026-02-28";

test("the total sits against the nap time for the age, with what is left before its top", () => {
  const now = d(8, 28, 18);
  // The parent's sheet: 2h22 of naps is under the 2h30 minimum, with 1h08 left before 3h30.
  assert.deepEqual(napAllowance(142 * MIN, SEVEN_MONTHS, [], now), {
    minMs: 150 * MIN,
    maxMs: 210 * MIN,
    place: "under",
    leftMs: 68 * MIN,
  });
  assert.equal(napAllowance(150 * MIN, SEVEN_MONTHS, [], now)?.place, "inside");
  assert.equal(napAllowance(210 * MIN, SEVEN_MONTHS, [], now)?.place, "inside");
  const over = napAllowance(220 * MIN, SEVEN_MONTHS, [], now);
  assert.deepEqual([over?.place, over?.leftMs], ["over", 0]);
});

test("the parent's own nap time for the age is the range", () => {
  const result = napAllowance(100 * MIN, SEVEN_MONTHS, [{ fromMonth: 7, napTotal: { min: 90, max: 120 } }], d(8, 28, 18));
  assert.deepEqual(result, { minMs: 90 * MIN, maxMs: 120 * MIN, place: "inside", leftMs: 20 * MIN });
});

test("no range without a birth date, or from 13 months, where the reference has no nap time", () => {
  assert.ok(napAllowance(60 * MIN, null, [], d(8, 28, 18)) === null);
  assert.ok(napAllowance(60 * MIN, "2025-06-01", [], d(8, 28, 18)) === null);
});
