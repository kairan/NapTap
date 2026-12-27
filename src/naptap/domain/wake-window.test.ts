import assert from "node:assert/strict";
import { afterAll, beforeAll, describe, test } from "vitest";
import type { LogEntry } from "./types.ts";
import {
  awakeBeforeSleepMs,
  nextSleep,
  nextSleepOnDay,
  wakeBandMinutes,
  wakeWindowHint,
} from "./wake-window.ts";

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
): LogEntry {
  return {
    id,
    kind: "sleep",
    startedAt: start.toISOString(),
    endedAt: end ? end.toISOString() : null,
    note: "",
  };
}

test("awake 2h after wake, 5-month baby → hint inside the reference 2h45", () => {
  const now = d(2026, 8, 28, 12, 0);
  const wakeEnd = d(2026, 8, 28, 10, 0);
  const entries: LogEntry[] = [
    sleep("s1", d(2026, 8, 28, 8, 0), wakeEnd),
  ];
  const hint = wakeWindowHint(entries, "2026-04-28", now);
  assert.deepEqual(hint, {
    kind: "hint",
    elapsedMs: 7_200_000,
    windowMs: 9_900_000,
    past: false,
  });
});

test("awake 20 minutes, under 1 month → hint inside the 1h window", () => {
  const now = d(2026, 8, 28, 12, 0);
  const wakeEnd = d(2026, 8, 28, 11, 40);
  const entries: LogEntry[] = [
    sleep("s1", d(2026, 8, 28, 11, 0), wakeEnd),
  ];
  const hint = wakeWindowHint(entries, "2026-09-10", now);
  assert.deepEqual(hint, {
    kind: "hint",
    elapsedMs: 1_200_000,
    windowMs: 3_600_000,
    past: false,
  });
});

test("null birth date with completed sleep → needs-birth-date", () => {
  const now = d(2026, 8, 28, 12, 0);
  const entries: LogEntry[] = [
    sleep("s1", d(2026, 8, 28, 10, 0), d(2026, 8, 28, 11, 0)),
  ];
  const hint = wakeWindowHint(entries, null, now);
  assert.deepEqual(hint, { kind: "needs-birth-date" });
  assert.equal(JSON.stringify(hint.kind).includes(":"), false);
});

test("open sleep → yield", () => {
  const now = d(2026, 8, 28, 12, 0);
  const entries: LogEntry[] = [
    sleep("s1", d(2026, 8, 28, 10, 0), null),
  ];
  const hint = wakeWindowHint(entries, "2026-04-28", now);
  assert.deepEqual(hint, { kind: "yield" });
});

test("open breast and completed sleep → yield", () => {
  const now = d(2026, 8, 28, 12, 0);
  const entries: LogEntry[] = [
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
  const entries: LogEntry[] = [
    { id: "a", kind: "sleep", startedAt: "2026-09-28T08:00:00.000Z", endedAt: "2026-09-28T09:00:00.000Z", note: "" },
    { id: "b", kind: "sleep", startedAt: "2026-09-28T11:12:00.000Z", endedAt: null, note: "" },
  ];
  assert.equal(awakeBeforeSleepMs(entries, "2026-09-28T11:12:00.000Z"), (2 * 60 + 12) * 60_000);
  assert.ok(awakeBeforeSleepMs([entries[1]], "2026-09-28T11:12:00.000Z") === null);
});

const HOUR = 60 * 60 * 1000;
const windowOf = (windowMs: number) => ({ kind: "hint" as const, elapsedMs: 0, windowMs, past: false });

test("the wake window runs on the day bar from when the baby woke, and is cut to the day", () => {
  const hint = windowOf(2.25 * HOUR);
  const dayStart = d(2026, 8, 28).getTime();
  assert.deepEqual(wakeBandMinutes(d(2026, 8, 28, 10).getTime(), hint, dayStart), {
    startMinute: 10 * 60,
    endMinute: 10 * 60 + 135,
  });
  // Woke at 23:00: it is cut at midnight.
  assert.deepEqual(wakeBandMinutes(d(2026, 8, 28, 23).getTime(), hint, dayStart), {
    startMinute: 23 * 60,
    endMinute: 1440,
  });
  // Woke yesterday evening: it runs into this morning, to 00:45.
  assert.deepEqual(wakeBandMinutes(d(2026, 8, 27, 22, 30).getTime(), hint, dayStart), {
    startMinute: 0,
    endMinute: 45,
  });
  // Woke long ago: the whole window is before today.
  assert.ok(wakeBandMinutes(d(2026, 8, 27, 12).getTime(), hint, dayStart) === null);
});

test("the day's first window is the shorter one, and the others follow it", () => {
  const night = sleep("n", d(2026, 8, 27, 20, 0), d(2026, 8, 28, 7, 0));
  const nap = sleep("a", d(2026, 8, 28, 9, 0), d(2026, 8, 28, 10, 0));
  const at = (entries: LogEntry[], now: Date, routine: Parameters<typeof wakeWindowHint>[3] = []) => {
    const hint = wakeWindowHint(entries, "2026-07-20", now, routine);
    assert.ok(hint.kind === "hint");
    return [hint.windowMs / 60_000, hint.past];
  };
  // 2 months old on 28 September: the reference is 1h15, then 2h.
  assert.deepEqual(at([night], d(2026, 8, 28, 8, 0)), [75, false]);
  assert.deepEqual(at([night], d(2026, 8, 28, 8, 15)), [75, false]);
  assert.deepEqual(at([night], d(2026, 8, 28, 8, 16)), [75, true]);
  assert.deepEqual(at([night, nap], d(2026, 8, 28, 11, 30)), [120, false]);
  // The parent's own figures for 2–3 months, and figures for another age, which change nothing.
  const own = [{ fromMonth: 2, wakeWindow: { min: 90, max: 135 } }];
  assert.deepEqual(at([night], d(2026, 8, 28, 8, 0), own), [90, false]);
  assert.deepEqual(at([night, nap], d(2026, 8, 28, 11, 30), own), [135, false]);
  const other = [{ fromMonth: 4, wakeWindow: { min: 10, max: 20 } }];
  assert.deepEqual(at([night], d(2026, 8, 28, 8, 0), other), [75, false]);
});

test("the next sleep is the wake-up time plus the wake window", () => {
  const woke = d(2026, 8, 28, 11, 0).getTime();
  assert.deepEqual(nextSleep(woke, windowOf(75 * 60_000)), {
    atMs: d(2026, 8, 28, 12, 15).getTime(),
    past: false,
  });
});

describe("on the days the clocks change in Europe/Lisbon", () => {
  let zone: string | undefined;
  beforeAll(() => {
    zone = process.env.TZ;
    process.env.TZ = "Europe/Lisbon";
  });
  afterAll(() => {
    if (zone === undefined) delete process.env.TZ;
    else process.env.TZ = zone;
  });

  test("the wake window is in clock minutes on a 25-hour day", () => {
    // Woke at 21:30 on 2026-10-25: 135 minutes later is 23:45.
    assert.deepEqual(
      wakeBandMinutes(d(2026, 9, 25, 21, 30).getTime(), windowOf(2.25 * HOUR), d(2026, 9, 25).getTime()),
      { startMinute: 21 * 60 + 30, endMinute: 23 * 60 + 45 },
    );
  });

  test("a wake window across the repeated hour of a 25-hour day still draws", () => {
    // Woke at 01:55 the first time the clocks read it (2026-10-25 in Europe/Lisbon); the window ends
    // 30 minutes later, at 01:25 the second time. Later never reads earlier, so it is not dropped.
    const woke = d(2026, 9, 25, 1, 55).getTime();
    const band = wakeBandMinutes(woke, windowOf(HOUR / 2), d(2026, 9, 25).getTime());
    assert.ok(band);
    assert.ok(band.endMinute >= band.startMinute);
    assert.equal(band.startMinute, 115);
  });

  test("the next sleep across the skipped hour is real time from the wake-up", () => {
    // 2026-03-29: up at 00:30, and 2h later the clocks read 03:30.
    const woke = d(2026, 2, 29, 0, 30).getTime();
    assert.equal(nextSleep(woke, windowOf(2 * HOUR)).atMs, d(2026, 2, 29, 3, 30).getTime());
    assert.deepEqual(wakeBandMinutes(woke, windowOf(2 * HOUR), d(2026, 2, 29).getTime()), {
      startMinute: 30,
      endMinute: 3 * 60 + 30,
    });
  });
});

test("Dia places the next sleep on the day it falls on, and only while the baby is awake", () => {
  // 5 months: after a nap the reference wake window is 2h45.
  const entries: LogEntry[] = [sleep("s1", d(2026, 8, 28, 8, 0), d(2026, 8, 28, 10, 0))];
  const now = d(2026, 8, 28, 11, 0);
  const today = d(2026, 8, 28);
  assert.deepEqual(nextSleepOnDay(entries, "2026-04-28", [], today, now), {
    atMs: d(2026, 8, 28, 12, 45).getTime(),
    minute: 12 * 60 + 45,
    past: false,
  });
  // It is not on another day.
  assert.ok(nextSleepOnDay(entries, "2026-04-28", [], d(2026, 8, 27), now) === null);
  // Gone by and still awake: it stays on the day, marked past.
  const late = nextSleepOnDay(entries, "2026-04-28", [], today, d(2026, 8, 28, 14, 0));
  assert.equal(late?.past, true);
  // No birth date, or asleep: nothing to place.
  assert.ok(nextSleepOnDay(entries, null, [], today, now) === null);
  const asleep: LogEntry[] = [...entries, sleep("s2", d(2026, 8, 28, 10, 50), null)];
  assert.ok(nextSleepOnDay(asleep, "2026-04-28", [], today, now) === null);
});

test("a next sleep past midnight is on the day it falls on", () => {
  const due = (woke: Date) => {
    const entries: LogEntry[] = [sleep("s1", d(2026, 8, 28, 20, 0), woke)];
    const on = (day: number) =>
      nextSleepOnDay(entries, "2026-04-28", [], d(2026, 8, day), d(2026, 8, 28, 22, 30))?.minute;
    return [on(28), on(29)];
  };
  assert.deepEqual(due(d(2026, 8, 28, 21, 30)), [undefined, 15]);
  assert.deepEqual(due(d(2026, 8, 28, 21, 15)), [undefined, 0]);
  assert.deepEqual(due(d(2026, 8, 28, 21, 14)), [23 * 60 + 59, undefined]);
});
