import assert from "node:assert/strict";
import { test } from "vitest";
import type { DaybookEntry } from "./types.ts";
import { awakeBeforeSleepMs, wakeBandMinutes, wakeWindowHint, wakeWindowMs } from "./wake-window.ts";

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
  assert.ok(awakeBeforeSleepMs([entries[1]], "2026-09-28T11:12:00.000Z") === null);
});

test("the typical band lands on the arc from when the baby woke, and is cut to the day", () => {
  const hour = 60 * 60 * 1000;
  const hint = {
    kind: "hint" as const,
    elapsedMs: hour,
    bandMinMs: 1.75 * hour,
    bandMaxMs: 2.25 * hour,
    place: "before" as const,
  };
  const dayStart = d(2026, 8, 28).getTime();
  assert.deepEqual(wakeBandMinutes(d(2026, 8, 28, 10).getTime(), hint, dayStart), {
    startMinute: 10 * 60 + 105,
    endMinute: 10 * 60 + 135,
  });
  // Woke at 23:00: the whole band falls after midnight, so nothing is drawn today.
  assert.ok(wakeBandMinutes(d(2026, 8, 28, 23).getTime(), hint, dayStart) === null);
  // Woke at 22:10: the band starts inside the day and is cut at midnight.
  assert.deepEqual(wakeBandMinutes(d(2026, 8, 28, 22, 10).getTime(), hint, dayStart), {
    startMinute: 22 * 60 + 10 + 105,
    endMinute: 1440,
  });
  // Woke yesterday evening: the band runs into this morning, from 00:15 to 00:45.
  assert.deepEqual(wakeBandMinutes(d(2026, 8, 27, 22, 30).getTime(), hint, dayStart), {
    startMinute: 15,
    endMinute: 45,
  });
  // Woke long ago: the whole band is before today.
  assert.ok(wakeBandMinutes(d(2026, 8, 27, 12).getTime(), hint, dayStart) === null);
});

test("wake window grows with age", () => {
  const now = d(2026, 8, 24, 12, 0);
  assert.equal(wakeWindowMs("2026-09-10", now), 45 * 60 * 1000);
  assert.equal(wakeWindowMs("2026-04-24", now), 2 * 60 * 60 * 1000);
  assert.equal(wakeWindowMs(null, now), 2 * 60 * 60 * 1000);
});

test("the typical band is in clock minutes on a 25-hour day", () => {
  const hour = 60 * 60 * 1000;
  const hint = {
    kind: "hint" as const,
    elapsedMs: hour,
    bandMinMs: 1.75 * hour,
    bandMaxMs: 2.25 * hour,
    place: "before" as const,
  };
  // Woke at 22:00 on 2026-10-25: 105 to 135 minutes later is 23:45 to 00:15, cut at midnight.
  assert.deepEqual(
    wakeBandMinutes(d(2026, 9, 25, 22).getTime(), hint, d(2026, 9, 25).getTime()),
    { startMinute: 23 * 60 + 45, endMinute: 1440 },
  );
});

test("a typical band across the repeated hour of a 25-hour day still draws", () => {
  const hour = 60 * 60 * 1000;
  const hint = {
    kind: "hint" as const,
    elapsedMs: 0,
    bandMinMs: 0,
    bandMaxMs: hour / 2,
    place: "inside" as const,
  };
  // Woke at 01:55 the first time the clocks read it (2026-10-25 in Europe/Lisbon); the band ends
  // 30 minutes later, at 01:25 the second time. Later never reads earlier, so it is not dropped.
  const woke = d(2026, 9, 25, 1, 55).getTime();
  const band = wakeBandMinutes(woke, hint, d(2026, 9, 25).getTime());
  assert.ok(band);
  assert.ok(band.endMinute >= band.startMinute);
  assert.equal(band.startMinute, 115);
});
