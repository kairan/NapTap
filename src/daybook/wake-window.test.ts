import assert from "node:assert/strict";
import { test } from "vitest";
import type { DaybookEntry } from "./types.ts";
import { awakeBeforeSleepMs, wakeWindowHint } from "./wake-window.ts";

function d(
  year: number,
  monthIndex: number,
  day: number,
  hour = 0,
  minute = 0,
  second = 0,
): Date {
  return new Date(year, monthIndex, day, hour, minute, second);
}

function sleep(
  id: string,
  start: Date,
  end: Date | null,
): DaybookEntry {
  return {
    id,
    kind: "sleep",
    startedAt: start.toISOString(),
    endedAt: end ? end.toISOString() : null,
    note: "",
  };
}

test("awake 2h after wake, 5-month baby → hint inside band", () => {
  const now = d(2026, 8, 28, 12, 0);
  const wakeEnd = d(2026, 8, 28, 10, 0);
  const entries: DaybookEntry[] = [
    sleep("s1", d(2026, 8, 28, 8, 0), wakeEnd),
  ];
  const hint = wakeWindowHint(entries, "2026-04-28", now);
  assert.deepEqual(hint, {
    kind: "hint",
    elapsedMs: 7_200_000,
    bandMinMs: 6_300_000,
    bandMaxMs: 8_100_000,
    place: "inside",
  });
});

test("awake 20 minutes, under 1 month → hint before band", () => {
  const now = d(2026, 8, 28, 12, 0);
  const wakeEnd = d(2026, 8, 28, 11, 40);
  const entries: DaybookEntry[] = [
    sleep("s1", d(2026, 8, 28, 11, 0), wakeEnd),
  ];
  const hint = wakeWindowHint(entries, "2026-09-10", now);
  assert.deepEqual(hint, {
    kind: "hint",
    elapsedMs: 1_200_000,
    bandMinMs: 1_800_000,
    bandMaxMs: 3_600_000,
    place: "before",
  });
});

test("null birth date with completed sleep → needs-birth-date", () => {
  const now = d(2026, 8, 28, 12, 0);
  const entries: DaybookEntry[] = [
    sleep("s1", d(2026, 8, 28, 10, 0), d(2026, 8, 28, 11, 0)),
  ];
  const hint = wakeWindowHint(entries, null, now);
  assert.deepEqual(hint, { kind: "needs-birth-date" });
  assert.equal(JSON.stringify(hint.kind).includes(":"), false);
});

test("open sleep → yield", () => {
  const now = d(2026, 8, 28, 12, 0);
  const entries: DaybookEntry[] = [
    sleep("s1", d(2026, 8, 28, 10, 0), null),
  ];
  const hint = wakeWindowHint(entries, "2026-04-28", now);
  assert.deepEqual(hint, { kind: "yield" });
});

test("open breast and completed sleep → yield", () => {
  const now = d(2026, 8, 28, 12, 0);
  const entries: DaybookEntry[] = [
    sleep("s1", d(2026, 8, 28, 8, 0), d(2026, 8, 28, 10, 0)),
    {
      id: "b1",
      kind: "breast",
      startedAt: d(2026, 8, 28, 11, 30).toISOString(),
      endedAt: null,
      runs: [
        {
          side: "left",
          startedAt: d(2026, 8, 28, 11, 30).toISOString(),
          endedAt: null,
        },
      ],
      note: "",
    },
  ];
  const hint = wakeWindowHint(entries, "2026-04-28", now);
  assert.deepEqual(hint, { kind: "yield" });
});

test("no entries, birth date set → yield", () => {
  const now = d(2026, 8, 28, 12, 0);
  const hint = wakeWindowHint([], "2026-04-28", now);
  assert.deepEqual(hint, { kind: "yield" });
});

test("awakeBeforeSleepMs measures from the previous finished sleep to the open one", () => {
  const entries: DaybookEntry[] = [
    { id: "a", kind: "sleep", startedAt: "2026-09-28T08:00:00.000Z", endedAt: "2026-09-28T09:00:00.000Z", note: "" },
    { id: "b", kind: "sleep", startedAt: "2026-09-28T11:12:00.000Z", endedAt: null, note: "" },
  ];
  assert.equal(awakeBeforeSleepMs(entries, "2026-09-28T11:12:00.000Z"), (2 * 60 + 12) * 60_000);
  assert.equal(awakeBeforeSleepMs([entries[1]], "2026-09-28T11:12:00.000Z"), null);
});
