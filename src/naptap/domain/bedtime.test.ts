import assert from "node:assert/strict";
import { afterAll, beforeAll, describe, test } from "vitest";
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
  assert.ok(result.pastMs === null);
});

test("it is the hour Rotina's plan gives, at any moment and with the parent's figures", () => {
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
    }
  }
});

test("once the window has gone by with no night started, it says so and the hour is not behind the clock", () => {
  const second = sleep("b", d(11, 27, 14, 0), d(11, 27, 15, 30), "nap");
  const now = d(11, 27, 19, 32);
  const result = bedtime([night, nap, second], BIRTH, [], now);
  assert.ok(result.kind === "forecast");
  // 3h30 after 15:30.
  assert.equal(result.pastMs, d(11, 27, 19).getTime());
  assert.ok(result.startMs >= now.getTime());
});

test("the window ends at the very minute Próximo sono says, off the plan's steps of five", () => {
  const log = [night, nap, sleep("b", d(11, 27, 14, 12), d(11, 27, 15, 27), "nap")];
  const at = (minute: number) => bedtime(log, BIRTH, [], d(11, 27, 18, minute));
  const before = at(56);
  assert.ok(before.kind === "forecast" && before.pastMs === null);
  const after = at(58);
  assert.ok(after.kind === "forecast");
  assert.equal(after.pastMs, d(11, 27, 18, 57).getTime());
});

test("a night sleep begun this evening means the night has started, and so does a waking in it", () => {
  const tonight = sleep("t", d(11, 27, 18, 40), null, "night");
  assert.deepEqual(bedtime([night, nap, tonight], BIRTH, [], d(11, 27, 20)), { kind: "started" });
  assert.deepEqual(bedtime([night, nap, tonight], BIRTH, [], d(11, 28, 2)), { kind: "started" });
  const woke = sleep("t", d(11, 27, 18, 40), d(11, 28, 2, 50), "night");
  assert.deepEqual(bedtime([night, nap, woke], BIRTH, [], d(11, 28, 3)), { kind: "started" });
});

test("a night with no kind that began before 19:00 is still the night when the baby wakes in it", () => {
  const unmarked = sleep("u", d(11, 26, 18, 30), d(11, 27, 2, 50));
  assert.deepEqual(bedtime([unmarked], BIRTH, [], d(11, 27, 2, 45)), { kind: "started" });
  assert.deepEqual(bedtime([unmarked], BIRTH, [], d(11, 27, 3)), { kind: "started" });
  // From 07:00 it was the start of the day after all, as in the plan.
  assert.equal(bedtime([unmarked], BIRTH, [], d(11, 27, 7)).kind, "forecast");
  // Yesterday's nap does not make tonight begin.
  assert.deepEqual(bedtime([sleep("y", d(11, 26, 14), d(11, 26, 15))], BIRTH, [], d(11, 27, 1)), { kind: "no-wake" });
});

test("on the first day in the app, a waking tonight does not take the night back", () => {
  const first = sleep("f", d(11, 27, 19), d(11, 27, 19, 45), "night");
  for (const now of [d(11, 27, 19, 30), d(11, 27, 20), d(11, 28, 0, 5), d(11, 28, 3)]) {
    assert.deepEqual(bedtime([first], BIRTH, [], now), { kind: "started" }, now.toString());
  }
});

test("asleep in last night's sleep is the night, with a stored end ahead or another sleep saved over it", () => {
  const now = d(11, 27, 7, 30);
  assert.deepEqual(bedtime([sleep("e", d(11, 26, 20), d(11, 27, 8), "night")], BIRTH, [], now), { kind: "started" });
  const open = sleep("o", d(11, 26, 19), null, "night");
  const over = sleep("v", d(11, 26, 20), d(11, 26, 20, 10), "nap");
  assert.deepEqual(bedtime([open, over], BIRTH, [], now), { kind: "started" });
});

test("while a nap runs the night is counted from when it is due to end", () => {
  const running = sleep("r", d(11, 27, 14), null, "nap");
  const result = bedtime([night, nap, running], BIRTH, [], d(11, 27, 14, 30));
  assert.ok(result.kind === "forecast");
  const done = bedtime([night, nap, sleep("r", d(11, 27, 14), d(11, 27, 14, 30), "nap")], BIRTH, [], d(11, 27, 14, 30));
  assert.ok(done.kind === "forecast");
  assert.ok(result.startMs > done.startMs);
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

  test("the window is real time from the last nap's end", () => {
    // Eight months old on each.
    for (const [month, day, birth] of [[2, 29, "2025-07-20"], [9, 25, "2026-02-20"]] as const) {
      const last = d(month, day, 15, 30);
      const entries = [
        sleep("n", d(month, day - 1, 19), d(month, day, 6, 30), "night"),
        sleep("a", d(month, day, 9), d(month, day, 10, 30), "nap"),
        sleep("b", d(month, day, 14), last, "nap"),
      ];
      const now = d(month, day, 16);
      const routine = routineFor(birth, [], now);
      assert.ok(routine);
      const result = bedtime(entries, birth, [], now);
      assert.ok(result.kind === "forecast", `${month + 1}-${day}`);
      assert.equal(result.startMs - last.getTime(), routine.values.wakeWindow.max * 60_000);
      // Up in that night, on the hour the clocks change.
      const waking = sleep("n", d(month, day - 1, 19), d(month, day, 0, 40), "night");
      assert.deepEqual(bedtime([waking], birth, [], new Date(d(month, day, 0, 50).getTime() + 3_600_000)), { kind: "started" });
    }
  });
});

test("with no night logged there is no hour to count the day from, naps or not", () => {
  assert.deepEqual(bedtime([], BIRTH, [], d(11, 27, 14)), { kind: "no-wake" });
  assert.deepEqual(bedtime([nap], BIRTH, [], d(11, 27, 14)), { kind: "no-wake" });
  // A nap running now is not the night.
  assert.deepEqual(bedtime([sleep("r", d(11, 27, 13), null, "nap")], BIRTH, [], d(11, 27, 14)), { kind: "no-wake" });
});

test("from 13 months, with no naps in the reference, there is an hour, and no window to go by", () => {
  const result = bedtime([night], "2025-06-01", [], d(11, 27, 20));
  assert.ok(result.kind === "forecast");
  assert.ok(result.pastMs === null);
});

test("without a birth date there is no routine to count from", () => {
  assert.deepEqual(bedtime([night, nap], null, [], d(11, 27, 14)), { kind: "needs-birth-date" });
});
