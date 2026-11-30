import assert from "node:assert/strict";
import { test } from "vitest";
import { bedtime } from "./bedtime.ts";
import type { LogEntry, SleepKind } from "./types.ts";

const d = (month: number, day: number, hour = 0, minute = 0) => new Date(2026, month, day, hour, minute);

function sleep(id: string, start: Date, end: Date | null, sleepKind?: SleepKind): LogEntry {
  return {
    id,
    kind: "sleep",
    startedAt: start.toISOString(),
    endedAt: end ? end.toISOString() : null,
    ...(sleepKind ? { sleepKind } : {}),
    note: "",
  };
}

// Five months on 2026-09-28: the reference wake window is 2h – 2h45.
const BIRTH = "2026-04-28";

test("the window runs from the end of today's last nap plus the wake window", () => {
  const entries = [
    sleep("a", d(8, 28, 9, 0), d(8, 28, 10, 0), "nap"),
    sleep("b", d(8, 28, 14, 0), d(8, 28, 15, 30), "nap"),
  ];
  assert.deepEqual(bedtime(entries, BIRTH, [], d(8, 28, 16)), {
    kind: "window",
    startMs: d(8, 28, 17, 30).getTime(),
    endMs: d(8, 28, 18, 15).getTime(),
    napRunning: false,
    past: false,
  });
});

test("a nap that runs late pushes the window later: while it runs it counts as ending now", () => {
  const entries = [sleep("r", d(8, 28, 16, 42), null, "nap")];
  const at = (hour: number, minute: number) => bedtime(entries, BIRTH, [], d(8, 28, hour, minute));
  assert.deepEqual(at(17, 0), {
    kind: "window",
    startMs: d(8, 28, 19, 0).getTime(),
    endMs: d(8, 28, 19, 45).getTime(),
    napRunning: true,
    past: false,
  });
  const later = at(17, 30);
  assert.equal(later.kind === "window" && later.startMs, d(8, 28, 19, 30).getTime());
});

test("the parent's own wake window for the age moves it", () => {
  const entries = [sleep("a", d(8, 28, 14, 0), d(8, 28, 15, 0), "nap")];
  const result = bedtime(entries, BIRTH, [{ fromMonth: 5, wakeWindow: { min: 180, max: 200 } }], d(8, 28, 16));
  assert.deepEqual(result, {
    kind: "window",
    startMs: d(8, 28, 18, 0).getTime(),
    endMs: d(8, 28, 18, 20).getTime(),
    napRunning: false,
    past: false,
  });
});

test("an unmarked sleep is a nap or the night as its page shows it: by its start hour", () => {
  const unmarked = [sleep("u", d(8, 28, 13, 0), d(8, 28, 14, 0))];
  const result = bedtime(unmarked, BIRTH, [], d(8, 28, 15));
  assert.equal(result.kind === "window" && result.startMs, d(8, 28, 16, 0).getTime());
  // Picked as the night on its page, the same sleep is the night that has started.
  const picked = [sleep("p", d(8, 28, 13, 0), null, "night")];
  assert.deepEqual(bedtime([sleep("a", d(8, 28, 9, 0), d(8, 28, 10, 0)), ...picked], BIRTH, [], d(8, 28, 15)), {
    kind: "started",
  });
});

test("yesterday's naps do not count", () => {
  const entries = [sleep("y", d(8, 27, 15, 0), d(8, 27, 16, 0), "nap")];
  assert.deepEqual(bedtime(entries, BIRTH, [], d(8, 28, 9)), { kind: "no-nap" });
});

test("a sleep marked as the night after the last nap means the night has started", () => {
  const entries = [
    sleep("a", d(8, 28, 14, 0), d(8, 28, 15, 0), "nap"),
    sleep("n", d(8, 28, 19, 10), null, "night"),
  ];
  assert.deepEqual(bedtime(entries, BIRTH, [], d(8, 28, 20)), { kind: "started" });
  // Last night, which began before today's naps, is not tonight's.
  const lastNight = [sleep("l", d(8, 27, 20, 0), d(8, 28, 6, 0), "night"), entries[0]];
  assert.equal(bedtime(lastNight, BIRTH, [], d(8, 28, 16)).kind, "window");
});

test("without a birth date there is no routine to count from", () => {
  const entries = [sleep("a", d(8, 28, 14, 0), d(8, 28, 15, 0), "nap")];
  assert.deepEqual(bedtime(entries, null, [], d(8, 28, 16)), { kind: "needs-birth-date" });
});

test("the window is real time from the nap's end on the day the clocks go back (Europe/Lisbon)", () => {
  // The nap ends at 00:30 on 2026-10-25; 2h later the clocks read 01:30 the second time.
  const end = d(9, 25, 0, 30);
  const entries = [sleep("a", d(9, 25, 0, 5), end, "nap")];
  const result = bedtime(entries, "2026-05-25", [], d(9, 25, 0, 40));
  assert.equal(result.kind === "window" && result.startMs - end.getTime(), 2 * 3_600_000);
});

test("overlapping naps: the window counts from the later wake, not the later start", () => {
  const entries = [
    sleep("a", d(8, 28, 10, 0), d(8, 28, 12, 0), "nap"),
    sleep("b", d(8, 28, 11, 0), d(8, 28, 11, 30), "nap"),
  ];
  const result = bedtime(entries, BIRTH, [], d(8, 28, 13));
  assert.equal(result.kind === "window" && result.startMs, d(8, 28, 14, 0).getTime());
});

test("a marked nap across midnight counts on the day it ends", () => {
  const entries = [sleep("x", d(8, 27, 23, 30), d(8, 28, 0, 30), "nap")];
  const result = bedtime(entries, BIRTH, [], d(8, 28, 1));
  assert.equal(result.kind === "window" && result.startMs, d(8, 28, 2, 30).getTime());
});

test("once the window has gone by with no night started, it says so", () => {
  const entries = [sleep("a", d(8, 28, 13, 0), d(8, 28, 14, 0), "nap")];
  const inside = bedtime(entries, BIRTH, [], d(8, 28, 16, 30));
  assert.equal(inside.kind === "window" && inside.past, false);
  const gone = bedtime(entries, BIRTH, [], d(8, 28, 18, 0));
  assert.equal(gone.kind === "window" && gone.past, true);
});

test("a night saved overlapping the last nap has not started until the nap's end", () => {
  const entries = [
    sleep("a", d(8, 28, 14, 0), d(8, 28, 16, 0), "nap"),
    sleep("n", d(8, 28, 14, 30), d(8, 28, 22, 0), "night"),
  ];
  assert.equal(bedtime(entries, BIRTH, [], d(8, 28, 17)).kind, "window");
});

test("a running nap wins over a finished one whose stored end is still ahead of the clock", () => {
  const entries = [
    sleep("a", d(8, 28, 10, 0), d(8, 28, 12, 0), "nap"),
    sleep("b", d(8, 28, 11, 0), null, "nap"),
  ];
  assert.deepEqual(bedtime(entries, BIRTH, [], d(8, 28, 11, 30)), {
    kind: "window",
    startMs: d(8, 28, 13, 30).getTime(),
    endMs: d(8, 28, 14, 15).getTime(),
    napRunning: true,
    past: false,
  });
});
