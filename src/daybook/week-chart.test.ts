import assert from "node:assert/strict";
import { test } from "vitest";
import { weekChart } from "./week-chart.ts";
import type { DaybookEntry } from "./types.ts";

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

test("seven local days ending today, oldest first", () => {
  const now = d(2026, 8, 28, 15, 0);
  const chart = weekChart([], now);
  assert.equal(chart.days.length, 7);
  assert.equal(chart.days[6].key, "2026-09-28");
  assert.equal(chart.days[6].today, true);
  assert.equal(chart.days[0].key, "2026-09-22");
  assert.equal(chart.days[0].today, false);
});

test("sleep across midnight splits into two day columns", () => {
  const now = d(2026, 8, 28, 15, 0);
  const entries = [
    sleep("s1", d(2026, 8, 27, 23, 0), d(2026, 8, 28, 2, 0)),
  ];
  const chart = weekChart(entries, now);
  const sep27 = chart.days.find((col) => col.key === "2026-09-27");
  const sep28 = chart.days.find((col) => col.key === "2026-09-28");
  assert.ok(sep27);
  assert.ok(sep28);
  assert.equal(sep27.sleepBlocks.length, 1);
  assert.equal(sep27.sleepBlocks[0].startMinute, 23 * 60);
  assert.equal(sep27.sleepBlocks[0].endMinute, 24 * 60);
  assert.equal(sep27.sleepMs, 3_600_000);
  assert.equal(sep28.sleepBlocks.length, 1);
  assert.equal(sep28.sleepBlocks[0].startMinute, 0);
  assert.equal(sep28.sleepBlocks[0].endMinute, 2 * 60);
  assert.equal(sep28.sleepMs, 7_200_000);
  for (const col of chart.days) {
    if (col.key !== "2026-09-27" && col.key !== "2026-09-28") {
      assert.equal(col.sleepMs, 0);
      assert.equal(col.sleepBlocks.length, 0);
    }
  }
});

test("averageSleepMs ignores days with zero sleep", () => {
  const now = d(2026, 8, 28, 15, 0);
  const entries = [
    sleep("s1", d(2026, 8, 27, 23, 0), d(2026, 8, 28, 2, 0)),
  ];
  const chart = weekChart(entries, now);
  const sep23 = chart.days.find((col) => col.key === "2026-09-23");
  assert.ok(sep23);
  assert.equal(sep23.sleepMs, 0);
  assert.equal(chart.averageSleepMs, 5_400_000);
});

test("averageSleepMs leaves out a day that has feeds or diapers but no sleep", () => {
  const now = d(2026, 8, 28, 15, 0);
  const entries: DaybookEntry[] = [
    sleep("s1", d(2026, 8, 27, 23, 0), d(2026, 8, 28, 2, 0)),
    {
      id: "dp",
      kind: "diaper",
      condition: "wet",
      at: d(2026, 8, 26, 9, 0).toISOString(),
      note: "",
    },
  ];
  const chart = weekChart(entries, now);
  // 2026-09-27 holds 1h of the night and 2026-09-28 holds 2h; 09-26 has a diaper, no sleep.
  assert.equal(chart.averageSleepMs, (3_600_000 + 7_200_000) / 2);
  assert.equal(chart.averageDays, 2);
});

test("averageDays counts the days the average covers, up to seven", () => {
  const now = d(2026, 8, 28, 15, 0);
  const one = weekChart([sleep("s1", d(2026, 8, 28, 1, 0), d(2026, 8, 28, 4, 0))], now);
  assert.equal(one.averageDays, 1);
  assert.equal(one.averageSleepMs, 3 * 3_600_000);
  const entries = Array.from({ length: 7 }, (_, i) =>
    sleep(`s${i}`, d(2026, 8, 22 + i, 1, 0), d(2026, 8, 22 + i, 3, 0)),
  );
  const full = weekChart(entries, now);
  assert.equal(full.averageDays, 7);
  assert.equal(full.averageSleepMs, 2 * 3_600_000);
});

test("diaper and breast minutes on the correct day; no sleep → null average", () => {
  const now = d(2026, 8, 28, 15, 0);
  const entries: DaybookEntry[] = [
    {
      id: "diaper-1",
      kind: "diaper",
      at: d(2026, 8, 28, 9, 15).toISOString(),
      condition: "wet",
      note: "",
    },
    {
      id: "breast-1",
      kind: "breast",
      startedAt: d(2026, 8, 28, 8, 0).toISOString(),
      endedAt: d(2026, 8, 28, 8, 10).toISOString(),
      runs: [
        {
          side: "left",
          startedAt: d(2026, 8, 28, 8, 0).toISOString(),
          endedAt: d(2026, 8, 28, 8, 10).toISOString(),
        },
      ],
      note: "",
    },
  ];
  const chart = weekChart(entries, now);
  const sep28 = chart.days.find((col) => col.key === "2026-09-28");
  const sep27 = chart.days.find((col) => col.key === "2026-09-27");
  assert.ok(sep28);
  assert.ok(sep27);
  assert.deepEqual(sep28.diaperMinutes, [9 * 60 + 15]);
  assert.deepEqual(sep28.feedMinutes, [8 * 60]);
  assert.deepEqual(sep27.diaperMinutes, []);
  assert.deepEqual(sep27.feedMinutes, []);
  assert.ok(chart.averageSleepMs === null);
  assert.equal(chart.averageDays, 0);
});

test("open sleep on today clips to now; yesterday has no slice", () => {
  const now = d(2026, 8, 28, 12, 0);
  const entries = [sleep("open", d(2026, 8, 28, 10, 0), null)];
  const chart = weekChart(entries, now);
  const sep28 = chart.days.find((col) => col.key === "2026-09-28");
  const sep27 = chart.days.find((col) => col.key === "2026-09-27");
  assert.ok(sep28);
  assert.ok(sep27);
  assert.equal(sep28.sleepBlocks.length, 1);
  assert.equal(sep28.sleepBlocks[0].open, true);
  assert.equal(sep28.sleepBlocks[0].endMinute, 12 * 60);
  assert.equal(sep28.sleepMs, 7_200_000);
  assert.equal(sep27.sleepBlocks.length, 0);
  assert.equal(sep27.sleepMs, 0);
});
