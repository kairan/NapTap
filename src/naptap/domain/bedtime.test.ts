import assert from "node:assert/strict";
import { test } from "vitest";
import { bedtime } from "./bedtime.ts";
import { dayPlan } from "./day-plan.ts";
import { routineFor } from "./routine.ts";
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

// Eight months on 2026-12-27.
const BIRTH = "2026-04-22";
const night = sleep("n", d(11, 26, 18, 35), d(11, 27, 6, 12), "night");
const nap = sleep("a", d(11, 27, 9, 2), d(11, 27, 10, 30), "nap");

test("with a nap still due, the night is counted from after it, not from the last nap logged", () => {
  const result = bedtime([night, nap], BIRTH, [], d(11, 27, 14, 12));
  assert.ok(result.kind === "forecast");
  // One wake window after the 10:30 wake had gone by at 14:00, with a nap still to come.
  assert.ok(result.startMs > d(11, 27, 17, 0).getTime());
  assert.equal(result.past, false);
});

test("it is the hour and the window Rotina's plan gives, at any moment and with the parent's figures", () => {
  const own = [{ fromMonth: 8, wakeWindow: { min: 180, max: 200 } }];
  for (const adjustments of [[], own]) {
    for (const hour of [7, 9, 10, 12, 14, 16, 18]) {
      const now = d(11, 27, hour, 30);
      const routine = routineFor(BIRTH, adjustments, now);
      assert.ok(routine);
      const plan = dayPlan([night, nap], routine, now);
      const result = bedtime([night, nap], BIRTH, adjustments, now);
      assert.ok(plan.kind === "plan" && result.kind === "forecast", `${hour}:30`);
      assert.equal(result.startMs, plan.night.startMs);
      assert.deepEqual(result.window, plan.night.window);
    }
  }
});

test("once the window has gone by with no night started, it says so and the hour is not behind the clock", () => {
  const second = sleep("b", d(11, 27, 14, 0), d(11, 27, 15, 30), "nap");
  const now = d(11, 27, 19, 32);
  const result = bedtime([night, nap, second], BIRTH, [], now);
  assert.ok(result.kind === "forecast");
  assert.equal(result.past, true);
  assert.ok(result.startMs >= now.getTime());
});

test("a night sleep begun this evening means the night has started, and so does a waking in it", () => {
  const tonight = sleep("t", d(11, 27, 18, 40), null, "night");
  assert.deepEqual(bedtime([night, nap, tonight], BIRTH, [], d(11, 27, 20)), { kind: "started" });
  assert.deepEqual(bedtime([night, nap, tonight], BIRTH, [], d(11, 28, 2)), { kind: "started" });
  const woke = sleep("t", d(11, 27, 18, 40), d(11, 28, 2, 50), "night");
  assert.deepEqual(bedtime([night, nap, woke], BIRTH, [], d(11, 28, 3)), { kind: "started" });
});

test("with no night logged there is no hour to count the day from, naps or not", () => {
  assert.deepEqual(bedtime([], BIRTH, [], d(11, 27, 14)), { kind: "no-wake" });
  assert.deepEqual(bedtime([nap], BIRTH, [], d(11, 27, 14)), { kind: "no-wake" });
  // A nap running now is not the night.
  assert.deepEqual(bedtime([sleep("r", d(11, 27, 13), null, "nap")], BIRTH, [], d(11, 27, 14)), { kind: "no-wake" });
});

test("from 13 months, with no naps in the reference, there is an hour and no window", () => {
  const result = bedtime([night], "2025-06-01", [], d(11, 27, 14));
  assert.ok(result.kind === "forecast");
  assert.ok(result.window === null);
  assert.equal(result.past, false);
});

test("without a birth date there is no routine to count from", () => {
  assert.deepEqual(bedtime([night, nap], null, [], d(11, 27, 14)), { kind: "needs-birth-date" });
});
