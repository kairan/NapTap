import assert from "node:assert/strict";
import { afterAll, beforeAll, describe, test } from "vitest";
import {
  dayPlan,
  isFirstWindow,
  napEditProblem,
  newSleepKind,
  plannedNapCount,
  tryNap,
  type DayPlan,
  type DaySimulation,
} from "./day-plan.ts";
import { referenceAge, resolveAge } from "./routine.ts";
import { formatClock } from "./time.ts";
import type { LogEntry, SleepKind } from "./types.ts";

const at = (hour: number, minute: number, day = 28) => new Date(2026, 8, day, hour, minute);
const sleep = (start: Date, end: Date | null, sleepKind?: SleepKind): LogEntry => ({
  id: `s-${start.getTime()}`,
  kind: "sleep",
  startedAt: start.toISOString(),
  endedAt: end ? end.toISOString() : null,
  ...(sleepKind ? { sleepKind } : {}),
  note: "",
});
const months = (age: number) => resolveAge(referenceAge(age), []);
const clock = (ms: number) => formatClock(new Date(ms));
const minutes = (ms: number) => ms / 60_000;
const lastNight = sleep(at(17, 50, 27), at(6, 8), "night");
const nap1 = sleep(at(8, 43), at(9, 58));
const nap2 = sleep(at(13, 13), at(14, 28));

function planned(
  entries: LogEntry[],
  now: Date,
  age = 8,
  simulation: DaySimulation | null = null,
): Extract<DayPlan, { kind: "plan" }> {
  const plan = dayPlan(entries, months(age), now, simulation);
  if (plan.kind !== "plan") assert.fail(plan.kind);
  return plan;
}

test("from the morning's wake, the day is planned to the night in steps of five minutes", () => {
  const plan = planned([lastNight], at(6, 30));
  assert.equal(clock(plan.wakeMs), "06:08");
  assert.deepEqual(
    plan.naps.map((nap) => [nap.state, clock(nap.startMs), clock(nap.endMs)]),
    [
      ["planned", "08:55", "10:10"],
      ["planned", "13:40", "14:55"],
    ],
  );
  assert.equal(clock(plan.night.startMs), "18:25");
  assert.ok(plan.night.window);
  assert.equal(clock(plan.night.window.opensMs), "17:40");
});

test("the parent's sheet: 6:08, two naps of 1:15 and 17:43 give 2:30, 12:25 and 14:55", () => {
  const plan = planned([lastNight, nap1, nap2, sleep(at(17, 43), null, "night")], at(18, 30));
  assert.ok(plan.night.started);
  assert.deepEqual(plan.naps.map((nap) => minutes(nap.awakeBeforeMs)), [155, 195]);
  assert.equal(minutes(plan.night.awakeBeforeMs), 195);
  assert.deepEqual(
    [plan.totals.napMs, plan.totals.nightMs, plan.totals.dayMs].map(minutes),
    [150, 745, 895],
  );
});

test("a logged nap is kept as it was, and the rest is counted from it", () => {
  const plan = planned([lastNight, nap1], at(11, 0));
  assert.deepEqual(
    plan.naps.map((nap) => [nap.state, clock(nap.startMs), clock(nap.endMs)]),
    [
      ["done", "08:43", "09:58"],
      ["planned", "13:30", "14:45"],
    ],
  );
});

test("each row names the sleep in the log it is, and none while it is still due", () => {
  const morning = planned([lastNight, nap1], at(11, 0));
  assert.equal(morning.wakeEntryId, lastNight.id);
  assert.deepEqual(morning.naps.map((nap) => nap.entryId), [nap1.id, null]);
  assert.ok(morning.night.entryId === null);
  // The wake-up is the last stretch of the night, and tonight is its first.
  const early = sleep(at(20, 0, 27), at(3, 0), "night");
  const late = sleep(at(3, 30), at(6, 8), "night");
  const openNap = sleep(at(13, 13), null, "nap");
  const running = planned([early, late, nap1, openNap], at(13, 50));
  assert.equal(running.wakeEntryId, late.id);
  assert.deepEqual(running.naps.map((nap) => nap.entryId), [nap1.id, openNap.id]);
  const first = sleep(at(18, 0), at(20, 0), "night");
  const second = sleep(at(20, 30), null, "night");
  assert.equal(planned([lastNight, nap1, nap2, first, second], at(21, 0)).night.entryId, first.id);
});

test("a running nap that outlasts its length, and a nap that is late, move with the clock", () => {
  const long = planned([lastNight, nap1, sleep(at(13, 13), null)], at(15, 1));
  assert.deepEqual([long.naps[1].state, clock(long.naps[1].endMs)], ["running", "15:05"]);
  // The night is counted from when the running nap is due to end, not from now.
  assert.equal(clock(long.night.startMs), "18:35");
  const late = planned([lastNight, nap1], at(14, 2));
  assert.equal(clock(late.naps[1].startMs), "14:05");
});

test("a waking in the night is not the start of the day, and no morning wake means no plan", () => {
  const waking = [sleep(at(19, 0, 27), at(2, 0)), sleep(at(2, 30), null)];
  assert.equal(dayPlan(waking, months(8), at(2, 10)).kind, "no-wake");
  assert.equal(dayPlan([], months(8), at(9, 0)).kind, "no-wake");
  const split = [sleep(at(19, 0, 27), at(2, 0)), sleep(at(2, 30), at(6, 8))];
  assert.equal(clock(planned(split, at(6, 30)).wakeMs), "06:08");
});

test("the nap count stays in the age's range, and an age with none plans the night alone", () => {
  for (const age of [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]) {
    const { values } = months(age);
    const count = plannedNapCount(values);
    assert.ok(values.napCount && count >= values.napCount.min && count <= values.napCount.max, `${age}`);
  }
  const plan = planned([lastNight], at(9, 0), 14);
  assert.deepEqual(plan.naps, []);
  assert.ok(plan.night.window === null);
  assert.equal(clock(plan.night.startMs), "18:40");
});

test("last night counts as the night even when it began before 19:00 with no kind", () => {
  const plan = planned([sleep(at(17, 43, 27), at(6, 8))], at(6, 30));
  assert.equal(clock(plan.wakeMs), "06:08");
  assert.equal(plan.naps.length, 2);
});

test("two short naps leave room for a third instead of a night in the afternoon", () => {
  const short = [lastNight, sleep(at(8, 40), at(9, 10)), sleep(at(11, 30), at(12, 0))];
  const plan = planned(short, at(12, 5));
  assert.deepEqual(plan.naps.map((nap) => nap.state), ["done", "done", "planned"]);
  assert.equal(clock(plan.night.startMs), "20:15");
});

test("a nap tried longer or later moves what comes after it, and only that", () => {
  const longer = tryNap(null, 0, { lengthMs: 105 * 60_000 }, at(6, 30));
  const plan = planned([lastNight], at(6, 30), 8, longer);
  assert.deepEqual(
    plan.naps.map((nap) => [clock(nap.startMs), clock(nap.endMs), nap.tried]),
    [
      ["08:55", "10:40", true],
      ["14:10", "15:25", false],
    ],
  );
  assert.equal(clock(plan.night.startMs), "18:55");
  const both = tryNap(longer, 1, { startMs: at(14, 0).getTime() }, at(6, 30));
  const later = planned([lastNight], at(6, 30), 8, both);
  assert.equal(clock(later.naps[0].endMs), "10:40");
  assert.deepEqual([clock(later.naps[1].startMs), later.naps[1].tried], ["14:00", true]);
});

test("what was tried gives way to the log, to the clock and to a new day", () => {
  const tried = tryNap(null, 0, { startMs: at(9, 30).getTime(), lengthMs: 30 * 60_000 }, at(6, 30));
  assert.equal(clock(planned([lastNight, nap1], at(11, 0), 8, tried).naps[0].startMs), "08:43");
  assert.equal(clock(planned([lastNight], at(9, 40), 8, { ...tried, naps: { 0: { startMs: at(9, 30).getTime() } } }).naps[0].startMs), "09:40");
  const nextDay = [sleep(at(19, 0), at(6, 8, 29))];
  const plan = planned(nextDay, at(6, 30, 29), 8, tried);
  assert.ok(plan.naps.every((nap) => !nap.tried));
  assert.deepEqual(Object.keys(tryNap(tried, 1, { lengthMs: 60_000 }, at(7, 0, 29)).naps), ["1"]);
});

test("a nap cannot be tried before the baby wakes, in the past, empty or past midnight", () => {
  const now = at(6, 30);
  const [first, second] = planned([lastNight], now).naps;
  const hour = 60 * 60_000;
  const problem = (nap: typeof first, start: Date, lengthMs: number) =>
    napEditProblem(nap, { startMs: start.getTime(), lengthMs }, now);
  assert.equal(problem(first, at(5, 0), hour), "before-wake");
  assert.equal(problem(first, at(6, 20), hour), "past");
  assert.equal(problem(second, at(9, 0), hour), "before-wake");
  assert.equal(problem(second, at(14, 0), 0), "empty");
  assert.equal(problem(second, at(23, 30), hour), "past-midnight");
  assert.ok(problem(second, at(23, 0), hour) === null);
});

test("once the naps are done, a sleep from the opening of the night's window is the night", () => {
  const kind = (entries: LogEntry[], start: Date) => newSleepKind(entries, months(8), start);
  // The second nap ended at 14:28, so the window opens at 17:15.
  assert.equal(kind([lastNight, nap1, nap2], at(17, 43)), "night");
  assert.equal(kind([lastNight, nap1, nap2], at(17, 15)), "night");
  assert.equal(kind([lastNight, nap1, nap2], at(16, 30)), "nap");
  // The second nap never came, and by now it is too late for one.
  assert.equal(kind([lastNight, nap1], at(17, 43)), "night");
  assert.equal(kind([lastNight, nap1], at(13, 30)), "nap");
  // Short naps: a third is still due, so an early afternoon sleep is not the night.
  assert.equal(kind([lastNight, sleep(at(8, 40), at(9, 10)), sleep(at(11, 30), at(12, 0))], at(15, 0)), "nap");
  assert.equal(kind([], at(17, 43)), "nap");
  assert.equal(newSleepKind([lastNight, nap1, nap2], null, at(17, 43)), "nap");
  assert.equal(kind([], at(20, 0)), "night");
  // Settling again after a false start goes on with the night.
  const falseStart = sleep(at(17, 43), at(18, 5), "night");
  assert.equal(kind([lastNight, nap1, nap2, falseStart], at(18, 25)), "night");
  // A nap added later, before a night already logged on that day.
  assert.equal(kind([lastNight, nap1, sleep(at(20, 30), at(6, 0, 29))], at(17, 30)), "nap");
  // From 13 months there is no nap to count from: the longest night for the age decides.
  assert.equal(newSleepKind([lastNight], months(14), at(18, 15)), "night");
  assert.equal(newSleepKind([lastNight], months(14), at(13, 0)), "nap");
});

test("a sleep before the morning is out is not tonight's night", () => {
  assert.equal(dayPlan([lastNight, sleep(at(6, 50), null)], months(8), at(7, 30)).kind, "no-wake");
  assert.equal(clock(planned([lastNight, sleep(at(6, 50), at(7, 40))], at(8, 0)).wakeMs), "07:40");
});

test("a night begun is asleep only while a stretch of it runs", () => {
  const asleep = (...night: LogEntry[]) => planned([lastNight, nap1, nap2, ...night], at(21, 0)).night.asleep;
  const first = sleep(at(18, 0), at(20, 0), "night");
  assert.equal(asleep(), false);
  assert.equal(asleep(sleep(at(18, 0), null, "night")), true);
  assert.equal(asleep(first), false);
  assert.equal(asleep(first, sleep(at(20, 30), null, "night")), true);
});

test("the night starts with its first stretch, whatever wakings follow", () => {
  const plan = planned([lastNight, nap1, nap2, sleep(at(19, 0), at(21, 0)), sleep(at(21, 20), null)], at(21, 30));
  assert.ok(plan.night.started);
  assert.equal(clock(plan.night.startMs), "19:00");
});

test("a nap that never came is dropped once going to bed is the better night", () => {
  const states = (now: Date) => planned([lastNight, nap1], now).naps.map((nap) => nap.state);
  assert.deepEqual(states(at(14, 30)), ["done", "planned"]);
  assert.deepEqual(states(at(20, 0)), ["done"]);
  assert.equal(clock(planned([lastNight, nap1], at(20, 0)).night.startMs), "20:00");
  const none = planned([lastNight], at(20, 0), 5);
  assert.deepEqual(none.naps, []);
  assert.equal(clock(none.night.startMs), "20:00");
});

test("a start tried earlier moves on with the clock, and a pause makes a running nap end later", () => {
  const tried = tryNap(null, 0, { startMs: at(12, 0).getTime() }, at(6, 30));
  assert.equal(clock(planned([lastNight], at(12, 1), 8, tried).naps[0].startMs), "12:05");
  const paused: LogEntry = { ...sleep(at(13, 10), null), pausedMs: 30 * 60_000 } as LogEntry;
  const nap = planned([lastNight, nap1, paused], at(13, 50)).naps[1];
  assert.deepEqual([clock(nap.endMs), minutes(nap.sleepMs)], ["14:55", 75]);
});

test("a running nap takes the length tried, and what comes after it follows", () => {
  const open = sleep(at(13, 13), null);
  const day = [lastNight, nap1, open];
  const end = (now: Date, lengthMin: number, entries = day) => {
    const nap = planned(entries, now, 8, tryNap(null, 1, { lengthMs: lengthMin * 60_000 }, now)).naps[1];
    return [clock(nap.endMs), nap.tried];
  };
  const shorter = planned(day, at(13, 50), 8, tryNap(null, 1, { lengthMs: 45 * 60_000 }, at(13, 50)));
  assert.deepEqual([shorter.naps[1].state, minutes(shorter.naps[1].sleepMs)], ["running", 45]);
  assert.equal(clock(planned(day, at(13, 50)).night.startMs), "18:00");
  assert.equal(clock(shorter.night.startMs), "17:30");
  assert.deepEqual(end(at(13, 50), 45), ["13:58", true]);
  assert.deepEqual(end(at(13, 50), 45, [lastNight, nap1, { ...open, pausedMs: 10 * 60_000 } as LogEntry]), ["14:08", true]);
  // Still asleep past the length tried, it moves on with the clock; past its own, it is no trial.
  assert.deepEqual(end(at(14, 1), 45), ["14:05", true]);
  assert.deepEqual(end(at(14, 41), 45), ["14:45", false]);
  assert.deepEqual(end(at(14, 41), 100), ["14:53", true]);
});

test("a start tried for a nap gives way once it is running, and a length once it is over", () => {
  const edit = { startMs: at(14, 0).getTime(), lengthMs: 45 * 60_000 };
  const tried = tryNap(null, 1, edit, at(11, 0));
  const running = planned([lastNight, nap1, sleep(at(13, 13), null)], at(13, 20), 8, tried).naps[1];
  assert.deepEqual([clock(running.startMs), clock(running.endMs), running.tried], ["13:13", "13:58", true]);
  const over = planned([lastNight, nap1, nap2], at(15, 0), 8, tried).naps[1];
  assert.deepEqual([clock(over.endMs), over.tried], ["14:28", false]);
});

test("a running nap cannot be tried as over already, empty or past midnight", () => {
  const now = at(13, 50);
  const paused = { ...sleep(at(13, 13), null), pausedMs: 10 * 60_000 } as LogEntry;
  const nap = planned([lastNight, nap1, paused], now).naps[1];
  const problem = (lengthMin: number) =>
    napEditProblem(nap, { startMs: nap.startMs, lengthMs: lengthMin * 60_000 }, now);
  assert.equal(problem(0), "empty");
  assert.equal(problem(26), "ended");
  assert.ok(problem(27) === null);
  assert.ok(problem(10 * 60 + 37) === null);
  assert.equal(problem(10 * 60 + 38), "past-midnight");
});

test("a night that ended before 05:00 is the wake-up once the day is on", () => {
  const early = [sleep(at(18, 30, 27), at(4, 50))];
  assert.equal(dayPlan(early, months(8), at(5, 30)).kind, "no-wake");
  assert.equal(clock(planned(early, at(7, 0)).wakeMs), "04:50");
});

test("figures at their extremes never plan more than ten naps, nor one before the baby wakes", () => {
  const spans = [{ min: 0, max: 1 }, { min: 1, max: 1439 }, { min: 1439, max: 1439 }];
  for (const wakeWindow of spans) {
    for (const napTotal of spans) {
      for (const napCount of [{ min: 0, max: 1 }, { min: 10, max: 10 }]) {
        const routine = months(8);
        const values = { ...routine.values, wakeWindow, napTotal, napCount };
        const plan = dayPlan([lastNight], { ...routine, values }, at(6, 30));
        if (plan.kind !== "plan") assert.fail(plan.kind);
        assert.ok(plan.naps.length <= 10);
        assert.ok(plan.naps.every((nap) => nap.awakeBeforeMs >= 0));
      }
    }
  }
});

test("a nap being tried stays in the plan, whatever start or length it is given", () => {
  const short = [lastNight, sleep(at(8, 40), at(9, 10)), sleep(at(11, 30), at(12, 0))];
  const extra = planned(short, at(12, 5), 8, tryNap(null, 2, { startMs: at(18, 0).getTime() }, at(12, 5)));
  assert.deepEqual([extra.naps.length, clock(extra.naps[2].startMs), extra.naps[2].tried], [3, "18:00", true]);
  // At 18:00 with one nap done the plan goes straight to bed, unless the parent tries a nap ahead.
  const evening = tryNap(null, 1, { startMs: at(18, 30).getTime() }, at(18, 0));
  assert.equal(planned([lastNight, nap1], at(18, 0)).naps.length, 1);
  assert.equal(planned([lastNight, nap1], at(18, 0), 8, evening).naps.length, 2);
  const late = planned([lastNight, nap1], at(16, 0), 8, tryNap(null, 1, { lengthMs: 135 * 60_000 }, at(16, 0)));
  assert.deepEqual([late.naps.length, late.naps[1].tried], [2, true]);
});

test("a tried start the clock has passed is no longer a trial once the nap is due anyway", () => {
  const tried = tryNap(null, 0, { startMs: at(8, 0).getTime() }, at(6, 30));
  assert.ok(planned([lastNight], at(8, 20), 8, tried).naps[0].tried);
  assert.ok(!planned([lastNight], at(9, 30), 8, tried).naps[0].tried);
});

test("the night's total leaves out the time awake logged in it", () => {
  const day = [lastNight, nap1, nap2];
  const first = sleep(at(18, 8), at(18, 38), "night");
  assert.equal(minutes(planned([...day, first], at(18, 48)).totals.nightMs), 12 * 60 - 10);
  const again = { ...sleep(at(18, 58), null, "night"), pausedMs: 5 * 60_000 } as LogEntry;
  assert.equal(minutes(planned([...day, first, again], at(20, 0)).totals.nightMs), 12 * 60 - 25);
});

test("a night that began before the last nap was ended is still the night", () => {
  const plan = planned([lastNight, nap1, sleep(at(16, 30), at(17, 45)), sleep(at(17, 40), null, "night")], at(18, 0));
  assert.ok(plan.night.started);
  assert.equal(plan.night.awakeBeforeMs, 0);
});

test("the shortest nap time a routine can hold still plans its naps", () => {
  const routine = months(8);
  const values = { ...routine.values, napCount: { min: 2, max: 2 }, napTotal: { min: 4, max: 4 } };
  const plan = dayPlan([lastNight], { ...routine, values }, at(6, 30));
  assert.ok(plan.kind === "plan" && plan.naps.length >= 2);
});

test("no hour of the evening makes a sleep the night while the day still has a nap", () => {
  const night = sleep(at(20, 30, 27), at(8, 0));
  const one = sleep(at(10, 30), at(11, 30));
  const two = sleep(at(14, 30), at(15, 50));
  // Six months, up at 8:00, at most three naps: the third is still due at 19:00.
  const kind = (entries: LogEntry[], start: Date) => newSleepKind(entries, months(6), start);
  assert.equal(kind([night, one, sleep(at(15, 40), at(16, 40))], at(19, 0)), "nap");
  assert.equal(kind([night, one, two], at(18, 15)), "nap");
  // The third is done: from the window's opening on, any sleep is the night.
  const three = sleep(at(17, 0), at(17, 30));
  assert.equal(kind([night, one, two, three], at(19, 45)), "night");
  // No more left than the age sleeps at night: the night, however few the naps.
  assert.equal(kind([night, one], at(21, 0)), "night");
});

test("below the most naps for the age, one more is planned when the night would be too long", () => {
  // Four months: three naps are usual and four the most. Bed at 18:00 would be a night of 13 hours.
  const day = (lastEnd: Date) => [
    sleep(at(19, 0, 27), at(7, 0)),
    sleep(at(9, 0), at(10, 0)),
    sleep(at(12, 0), at(13, 0)),
    sleep(at(15, 0), lastEnd),
  ];
  assert.equal(planned(day(at(15, 30)), at(15, 45), 4).naps.length, 4);
  assert.equal(newSleepKind(day(at(15, 30)), months(4), at(17, 55)), "nap");
  assert.equal(planned(day(at(16, 50)), at(17, 0), 4).naps.length, 3);
  assert.equal(newSleepKind(day(at(16, 50)), months(4), at(19, 0)), "night");
});

test("the day's first window is counted from the morning's wake, and from no other", () => {
  const woke = (log: LogEntry[], since: Date, now: Date) => isFirstWindow(log, since.getTime(), now);
  assert.ok(woke([lastNight], at(6, 8), at(7, 0)));
  assert.ok(!woke([lastNight, nap1], at(9, 58), at(11, 0)));
  // Up in the night, and with no night logged, there is no morning to be first in.
  assert.ok(!woke([sleep(at(19, 0, 27), at(2, 0))], at(2, 0), at(2, 10)));
  assert.ok(!woke([nap1], at(9, 58), at(11, 0)));
  // As in the plan: up from 05:00, or earlier once 07:00 comes with no later sleep.
  assert.ok(woke([sleep(at(19, 0, 27), at(5, 0))], at(5, 0), at(5, 30)));
  assert.ok(!woke([sleep(at(19, 0, 27), at(4, 50))], at(4, 50), at(5, 30)));
  assert.ok(woke([sleep(at(19, 0, 27), at(4, 50))], at(4, 50), at(7, 0)));
  // Asleep again at 06:15 is the night going on, unless the parent said it was a nap.
  assert.ok(woke([lastNight, sleep(at(6, 15), at(6, 50))], at(6, 50), at(7, 0)));
  assert.ok(!woke([lastNight, sleep(at(6, 15), at(6, 50), "nap")], at(6, 50), at(7, 0)));
});

test("a short first window does not bring the evening forward, nor a long one hold it back", () => {
  const kind = (wakeWindow: { min: number; max: number }, log: LogEntry[], start: Date) => {
    const routine = months(8);
    return newSleepKind(log, { ...routine, values: { ...routine.values, wakeWindow } }, start);
  };
  // Naps done at 13:15 and the night due at 16:45: at 14:20 it is one more nap.
  const early = [lastNight, sleep(at(7, 10), at(8, 25)), sleep(at(12, 0), at(13, 15))];
  assert.equal(kind({ min: 60, max: 210 }, early, at(14, 20)), "nap");
  assert.equal(kind({ min: 60, max: 210 }, early, at(16, 0)), "night");
  // Both windows 3h30, naps done at 14:28: bed at 17:40 is the night, a little early.
  assert.equal(kind({ min: 210, max: 210 }, [lastNight, nap1, nap2], at(17, 40)), "night");
});

test("the first window sets the first nap alone, and the other one every sleep after it", () => {
  const routine = months(8);
  const values = { ...routine.values, wakeWindow: { min: 150, max: 210 } };
  const plan = dayPlan([lastNight], { ...routine, values }, at(6, 30));
  assert.ok(plan.kind === "plan");
  assert.deepEqual(plan.naps.map((nap) => clock(nap.startMs)), ["08:40", "13:25"]);
  assert.equal(clock(plan.night.startMs), "18:10");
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

  for (const [name, month, day, hours] of [
    ["forward", 2, 28, 23],
    ["back", 9, 24, 25],
  ] as const) {
    test(`the night the clocks go ${name} ends at the same clock time, and no nap comes or goes`, () => {
      const on = (hour: number, minute: number, date: number = day) => new Date(2026, month, date, hour, minute);
      const log = [
        sleep(on(18, 0, day - 1), on(6, 8)),
        sleep(on(8, 43), on(9, 58)),
        sleep(on(13, 0), on(14, 15)),
      ];
      const plan = planned(log, on(15, 0));
      assert.equal(minutes(plan.night.endMs - plan.wakeMs), hours * 60);
      assert.equal(clock(plan.night.endMs), "06:08");
      assert.equal(plan.naps.length, 2);
      assert.equal(clock(plan.night.startMs), "17:45");
      assert.equal(newSleepKind(log, months(8), on(17, 30)), "night");
    });
  }
});

test("from 13 months a nap logged all the same does not bring the night to midday", () => {
  const log = [sleep(at(19, 30, 27), at(7, 0)), sleep(at(10, 15), at(11, 15))];
  const plan = planned(log, at(14, 30), 13);
  assert.deepEqual([clock(plan.night.startMs), plan.night.window], ["19:30", null]);
  assert.equal(newSleepKind(log, months(13), at(14, 30)), "nap");
  assert.equal(newSleepKind(log, months(13), at(19, 10)), "night");
  // The same when the parent's own figures say no naps.
  const values = { ...months(8).values, napCount: { min: 0, max: 0 } };
  const own = dayPlan(log, { ...months(8), values }, at(14, 30));
  assert.ok(own.kind === "plan" && own.night.window === null);
});

test("before 07:00 a sleep is a nap only once the baby has been up for a wake window", () => {
  const newborn = [sleep(at(22, 0, 27), at(5, 30))];
  assert.equal(newSleepKind(newborn, months(0), at(6, 0)), "nap");
  assert.equal(newSleepKind(newborn, months(0), at(5, 45)), "night");
  assert.equal(newSleepKind([lastNight], months(8), at(6, 50)), "night");
});

test("a sleep added before a night already logged is a nap only on a day short of naps", () => {
  const night = sleep(at(20, 30), at(6, 0, 29), "night");
  assert.equal(newSleepKind([lastNight, nap1, night], months(8), at(18, 45)), "nap");
  const afterMidnight = sleep(at(0, 15, 29), at(6, 0, 29), "night");
  assert.equal(newSleepKind([lastNight, nap1, afterMidnight], months(8), at(18, 45)), "nap");
  assert.equal(newSleepKind([lastNight, nap1, nap2, sleep(at(18, 30), at(6, 0, 29), "night")], months(8), at(17, 43)), "night");
});

test("a late stretch added before one already logged is the night, however few the naps", () => {
  const later = sleep(at(2, 0, 29), at(6, 0, 29), "night");
  assert.equal(newSleepKind([lastNight, nap1, later], months(8), at(23, 0)), "night");
});

test("one more nap past the most for the age gives way as the night left without it gets shorter", () => {
  // Six months: at most three naps, and a fourth only for a night of more than 13h30.
  const log = [
    sleep(at(19, 0, 27), at(7, 0)),
    sleep(at(9, 0), at(9, 30)),
    sleep(at(11, 30), at(12, 0)),
    sleep(at(14, 0), at(14, 30)),
  ];
  assert.equal(planned(log, at(17, 15), 6).naps.length, 4);
  assert.equal(planned(log, at(17, 45), 6).naps.length, 3);
  assert.equal(newSleepKind(log, months(6), at(17, 45)), "night");
});

test("inside a sleep that has since ended the baby is not up yet", () => {
  assert.equal(dayPlan([sleep(at(20, 0, 27), at(8, 0))], months(8), at(7, 30)).kind, "no-wake");
});

test("a night counts unless it was over before the last nap began", () => {
  const log = (napAt: Date, napTo: Date) => [
    lastNight,
    nap1,
    sleep(at(18, 0), at(20, 0), "night"),
    sleep(napAt, napTo, "nap"),
  ];
  const inside = planned(log(at(18, 30), at(19, 0)), at(20, 30));
  assert.deepEqual([inside.night.started, clock(inside.night.startMs)], [true, "18:00"]);
  assert.ok(!planned(log(at(20, 10), at(20, 25)), at(20, 30)).night.started);
});
