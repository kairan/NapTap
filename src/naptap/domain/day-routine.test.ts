import assert from "node:assert/strict";
import { afterAll, beforeAll, describe, test } from "vitest";
import { dayPlan } from "./day-plan.ts";
import { dayRoutine } from "./day-routine.ts";
import { formatRoutineMinutes, referenceAge, resolveAge } from "./routine.ts";
import { formatClock } from "./time.ts";
import type { LogEntry, SleepKind } from "./types.ts";

const at = (hour: number, minute: number, day = 28) => new Date(2026, 8, day, hour, minute);
const sleep = (start: Date, end: Date | null, sleepKind?: SleepKind, pausedMs?: number): LogEntry => ({
  id: `s-${start.getTime()}`,
  kind: "sleep",
  startedAt: start.toISOString(),
  endedAt: end?.toISOString() ?? null,
  ...(sleepKind ? { sleepKind } : {}),
  ...(pausedMs ? { pausedMs } : {}),
  note: "",
});
const length = (ms: number) => formatRoutineMinutes(Math.floor(ms / 60_000));

/** Each step as "08:43 nap 1h15", then the time awake after it. */
function told(entries: LogEntry[], day: Date, now: Date): string[] {
  return dayRoutine(entries, day, now).flatMap((step) => [
    [
      formatClock(new Date(step.startMs)),
      step.kind,
      ...("sleepMs" in step ? [length(step.sleepMs)] : []),
      ...("running" in step && step.running ? ["running"] : []),
    ].join(" "),
    ...(step.awakeMs === null ? [] : [length(step.awakeMs)]),
  ]);
}

const lastNight = sleep(at(17, 50, 27), at(6, 8), "night");
const nap1 = sleep(at(8, 43), at(9, 58), "nap");
const nap2 = sleep(at(13, 13), at(14, 28), "nap");
const tonight = sleep(at(17, 43), at(6, 30, 29), "night");
const wholeDay = [lastNight, nap1, nap2, tonight];

test("a past day reads from its wake-up to the night, with the night's real length", () => {
  const steps = ["06:08 wake", "2h35", "08:43 nap 1h15", "3h15", "13:13 nap 1h15", "3h15", "17:43 night 12h47"];
  assert.deepEqual(told(wholeDay, at(0, 0), at(12, 0, 30)), steps);
  // What a later day holds does not change it.
  const later = [...wholeDay, sleep(at(9, 0, 29), at(10, 0, 29), "nap"), sleep(at(18, 0, 29), at(6, 0, 30), "night")];
  assert.deepEqual(told(later, at(0, 0), at(12, 0, 30)), steps);
});

test("each step names the entry it opens: the wake-up its last stretch, the night its first", () => {
  const early = sleep(at(20, 0, 27), at(3, 0), "night");
  const late = sleep(at(3, 30), at(6, 8), "night");
  const first = sleep(at(19, 0), at(1, 30, 29), "night");
  const again = sleep(at(2, 0, 29), at(6, 30, 29), "night");
  const steps = dayRoutine([early, late, nap1, first, again], at(0, 0), at(12, 0, 30));
  assert.deepEqual(
    steps.map((step) => ("entryId" in step ? step.entryId : null)),
    [late.id, nap1.id, first.id],
  );
});

test("the night leaves out its wakings and its pauses", () => {
  const night = [
    sleep(at(19, 0), at(23, 0), "night", 10 * 60_000),
    sleep(at(23, 30), at(2, 0, 29), "night"),
    sleep(at(2, 20, 29), at(6, 0, 29), "night"),
  ];
  assert.deepEqual(told(night, at(0, 0), at(12, 0, 30)), ["19:00 night 10h"]);
});

test("today ends at now while the baby is awake, and plans nothing", () => {
  assert.deepEqual(told([lastNight, nap1], at(0, 0), at(11, 0)), [
    "06:08 wake",
    "2h35",
    "08:43 nap 1h15",
    "1h02",
    "11:00 now",
  ]);
  assert.deepEqual(told([lastNight], at(0, 0), at(6, 30)), ["06:08 wake", "22min", "06:30 now"]);
});

test("a sleep running is the last step, counted up to now", () => {
  const napping = [lastNight, nap1, sleep(at(13, 13), null, "nap")];
  assert.equal(told(napping, at(0, 0), at(13, 50)).at(-1), "13:13 nap 37min running");
  const inBed = [lastNight, nap1, nap2, sleep(at(17, 43), null, "night")];
  assert.equal(told(inBed, at(0, 0), at(18, 30)).at(-1), "17:43 night 47min running");
  // The same night, read from the next day while it still runs.
  assert.equal(told(inBed, at(0, 0), at(3, 0, 29)).at(-1), "17:43 night 9h17 running");
});

test("Agora is only there while the baby is awake for the day", () => {
  // Asleep again before the day has begun: that sleep is on no step, and the baby is not up.
  const backAsleep = [sleep(at(5, 30), at(6, 0), "nap"), sleep(at(6, 30), null)];
  assert.deepEqual(told(backAsleep, at(0, 0), at(6, 50)), ["05:30 nap 30min"]);
  // Up between two stretches of the night.
  const waking = [lastNight, sleep(at(19, 0), at(22, 0), "night")];
  assert.deepEqual(told(waking, at(0, 0), at(22, 30)), ["06:08 wake", "12h52", "19:00 night 3h"]);
});

test("a sleep with no kind that ran past midnight is the night, not one more nap", () => {
  const log = [sleep(at(8, 43), at(9, 58)), sleep(at(17, 50), at(6, 8, 29))];
  assert.deepEqual(told(log, at(0, 0), at(12, 0, 30)), ["08:43 nap 1h15", "7h52", "17:50 night 12h18"]);
  assert.equal(told(log, at(0, 0, 29), at(12, 0, 30))[0], "06:08 wake");
});

// Hoje showed "Noite 19:00 – 04:19" and "Noite 04:42 – 07:32", neither marked, and Dia read 0.
test("a broken night with no kinds is one night, on the day it began", () => {
  const log = [
    sleep(at(15, 0), at(16, 0)),
    sleep(at(19, 0), at(4, 19, 29)),
    sleep(at(4, 42, 29), at(7, 32, 29)),
    sleep(at(10, 17, 29), at(11, 21, 29)),
  ];
  const now = at(17, 37, 29);
  assert.deepEqual(told(log, at(0, 0), now), ["15:00 nap 1h", "3h", "19:00 night 12h09"]);
  assert.deepEqual(told(log, at(0, 0, 29), now).slice(0, 3), ["07:32 wake", "2h45", "10:17 nap 1h04"]);
});

test("a day tells what was logged: no wake-up, no night, no naps, or nothing at all", () => {
  const now = at(12, 0, 30);
  assert.deepEqual(told([nap1, nap2], at(0, 0), now), ["08:43 nap 1h15", "3h15", "13:13 nap 1h15"]);
  assert.deepEqual(told([lastNight, nap1], at(0, 0), now), ["06:08 wake", "2h35", "08:43 nap 1h15"]);
  assert.deepEqual(told([lastNight, tonight], at(0, 0), now), ["06:08 wake", "11h35", "17:43 night 12h47"]);
  assert.deepEqual(told([], at(0, 0), now), []);
  assert.deepEqual(told([], at(0, 0, 30), now), []);
});

test("in the small hours today has not begun, and yesterday holds the night", () => {
  const log = [nap1, sleep(at(19, 0), at(2, 0, 29), "night")];
  assert.deepEqual(told(log, at(0, 0, 29), at(2, 10, 29)), []);
  assert.equal(told(log, at(0, 0), at(2, 10, 29)).at(-1), "19:00 night 7h");
});

test("a sleep that ran to midnight is the night, also from the morning or ending on the hour", () => {
  // A morning nap nobody stopped, read the next day.
  assert.deepEqual(told([lastNight, sleep(at(10, 0), null, "nap")], at(0, 0), at(8, 0, 29)), [
    "06:08 wake",
    "3h52",
    "10:00 night 22h running",
  ]);
  for (const kind of ["nap", "night"] as const) {
    const log = [sleep(at(10, 0), at(1, 0, 29), kind)];
    assert.deepEqual(told(log, at(0, 0), at(12, 0, 30)), ["10:00 night 15h"], kind);
  }
  const toMidnight = [sleep(at(18, 0), at(0, 0, 29))];
  assert.deepEqual(told(toMidnight, at(0, 0), at(12, 0, 30)), ["18:00 night 6h"]);
  assert.deepEqual(told(toMidnight, at(0, 0, 29), at(12, 0, 30)), ["00:00 wake"]);
});

test("no sleep is told on two days", () => {
  const now = at(12, 0, 30);
  assert.deepEqual(told([sleep(at(10, 0), at(1, 0, 29), "night")], at(0, 0, 27), now), []);
  assert.deepEqual(told([sleep(at(10, 0), at(0, 0, 29), "night")], at(0, 0, 27), now), []);
  const early = [sleep(at(19, 0, 27), at(3, 0)), sleep(at(4, 0), at(1, 0, 29))];
  assert.deepEqual(told(early, at(0, 0, 27), now), ["19:00 night 8h"]);
  assert.deepEqual(told(early, at(0, 0), now), ["04:00 night 21h"]);
});

test("a sleep already going when the night ended leaves no wake-up to tell", () => {
  const log = [sleep(at(20, 0, 27), at(6, 0), "night"), sleep(at(5, 0), at(1, 0, 29), "nap")];
  assert.deepEqual(told(log, at(0, 0), at(12, 0, 30)), ["05:00 night 20h"]);
});

test("a night stretch over before the last nap began is told as a nap, not left out", () => {
  const log = [lastNight, sleep(at(14, 0), at(15, 0), "night"), sleep(at(16, 0), at(17, 0), "nap"), tonight];
  assert.deepEqual(told(log, at(0, 0), at(12, 0, 30)), [
    "06:08 wake",
    "7h52",
    "14:00 nap 1h",
    "1h",
    "16:00 nap 1h",
    "43min",
    "17:43 night 12h47",
  ]);
});

test("sleeps that overlap never go back in time, nor count time awake inside one", () => {
  const now = at(12, 0, 30);
  const napInNight = [lastNight, sleep(at(18, 0), at(6, 0, 29), "night"), sleep(at(19, 0), at(19, 30), "nap")];
  assert.deepEqual(told(napInNight, at(0, 0), now), ["06:08 wake", "11h52", "18:00 night 12h", "0min", "19:00 nap 30min"]);
  const naps = [sleep(at(9, 0), at(11, 0), "nap"), sleep(at(10, 0), at(10, 30), "nap"), sleep(at(12, 0), at(13, 0), "nap")];
  assert.deepEqual(told(naps, at(0, 0), now), ["09:00 nap 2h", "0min", "10:00 nap 30min", "1h", "12:00 nap 1h"]);
});

test("a nap leaves out its pause, and the time awake is counted from its end", () => {
  const log = [sleep(at(9, 0), at(10, 0), "nap", 15 * 60_000), sleep(at(12, 0), at(13, 0), "nap")];
  assert.deepEqual(told(log, at(0, 0), at(12, 0, 30)), ["09:00 nap 45min", "2h", "12:00 nap 1h"]);
});

test("a day still to come has nothing to tell, whatever began the evening before", () => {
  assert.deepEqual(told([lastNight, nap1], at(0, 0, 29), at(15, 0)), []);
  assert.deepEqual(told([sleep(at(9, 0, 29), at(10, 0, 29), "nap")], at(0, 0, 29), at(15, 0)), []);
});

test("today wakes when Plano de hoje says it did", () => {
  const split = [sleep(at(19, 0, 27), at(2, 0)), sleep(at(2, 30), at(6, 8))];
  for (const now of [at(2, 10), at(5, 0), at(6, 30), at(11, 0)]) {
    const plan = dayPlan(split, resolveAge(referenceAge(8), []), now);
    const first = dayRoutine(split, at(0, 0), now).at(0);
    assert.equal(first?.startMs ?? null, plan.kind === "plan" ? plan.wakeMs : null, now.toString());
  }
});

describe("on the days the clocks change in Lisbon", () => {
  let zone: string | undefined;
  beforeAll(() => {
    zone = process.env.TZ;
    process.env.TZ = "Europe/Lisbon";
  });
  afterAll(() => {
    if (zone === undefined) delete process.env.TZ;
    else process.env.TZ = zone;
  });

  // The clocks change in the small hours of `date`: 20:00 to 07:00 is an hour short, or long.
  for (const [name, month, date, night] of [
    ["2026-03-29", 2, 29, "10h"],
    ["2026-10-25", 9, 25, "12h"],
  ] as const) {
    test(`${name}: the night before it, and the day itself, keep their real lengths`, () => {
      const on = (day: number, hour: number, minute = 0) => new Date(2026, month, day, hour, minute);
      const log = [
        sleep(on(date - 1, 20), on(date, 7), "night"),
        sleep(on(date, 9, 30), on(date, 10, 30), "nap"),
        sleep(on(date, 20), on(date + 1, 7), "night"),
      ];
      const now = on(date + 2, 12);
      assert.deepEqual(told(log, on(date - 1, 0), now), [`20:00 night ${night}`]);
      assert.deepEqual(told(log, on(date, 0), now), ["07:00 wake", "2h30", "09:30 nap 1h", "9h30", "20:00 night 11h"]);
    });
  }
});
