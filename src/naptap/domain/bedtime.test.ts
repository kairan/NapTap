import assert from "node:assert/strict";
import { afterAll, beforeAll, describe, test } from "vitest";
import { bedtime, type Bedtime } from "./bedtime.ts";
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

/** Asked as Hoje asks: of the plan the same log gives. */
function bedtimeOf(entries: LogEntry[], birthDate: string | null, now: Date): Bedtime | null {
  const routine = routineFor(birthDate, [], now);
  return bedtime(entries, routine && dayPlan(entries, routine, now), now);
}

test("while there is a plan it gives the night's hour, and nothing stands in for it", () => {
  for (const hour of [7, 9, 12, 16, 20]) {
    assert.ok(bedtimeOf([night, nap], BIRTH, d(11, 27, hour, 30)) === null, `${hour}:30`);
  }
  // From 13 months the plan has no naps, and is a plan all the same.
  assert.ok(bedtimeOf([night], "2025-06-01", d(11, 27, 20)) === null);
  const tonight = sleep("t", d(11, 27, 18, 40), null, "night");
  assert.ok(bedtimeOf([night, nap, tonight], BIRTH, d(11, 27, 20)) === null);
});

test("past midnight the night has started, and so it has through a waking in it", () => {
  const tonight = sleep("t", d(11, 27, 18, 40), null, "night");
  assert.deepEqual(bedtimeOf([night, nap, tonight], BIRTH, d(11, 28, 2)), { kind: "started" });
  const woke = sleep("t", d(11, 27, 18, 40), d(11, 28, 2, 50), "night");
  assert.deepEqual(bedtimeOf([night, nap, woke], BIRTH, d(11, 28, 3)), { kind: "started" });
});

test("a night with no kind that began before 19:00 is still the night when the baby wakes in it", () => {
  const unmarked = sleep("u", d(11, 26, 18, 30), d(11, 27, 2, 50));
  assert.deepEqual(bedtimeOf([unmarked], BIRTH, d(11, 27, 2, 45)), { kind: "started" });
  assert.deepEqual(bedtimeOf([unmarked], BIRTH, d(11, 27, 3)), { kind: "started" });
  // From 07:00 it was the start of the day after all, as in the plan.
  assert.ok(bedtimeOf([unmarked], BIRTH, d(11, 27, 7)) === null);
  // Yesterday's nap does not make tonight begin.
  assert.deepEqual(bedtimeOf([sleep("y", d(11, 26, 14), d(11, 26, 15))], BIRTH, d(11, 27, 1)), { kind: "no-wake" });
});

test("on the first day in the app, a waking tonight does not take the night back", () => {
  const first = sleep("f", d(11, 27, 19), d(11, 27, 19, 45), "night");
  for (const now of [d(11, 27, 19, 30), d(11, 27, 20), d(11, 28, 0, 5), d(11, 28, 3)]) {
    assert.deepEqual(bedtimeOf([first], BIRTH, now), { kind: "started" }, now.toString());
  }
});

test("asleep in last night's sleep is the night, with a stored end ahead or another sleep saved over it", () => {
  const now = d(11, 27, 7, 30);
  assert.deepEqual(bedtimeOf([sleep("e", d(11, 26, 20), d(11, 27, 8), "night")], BIRTH, now), { kind: "started" });
  const open = sleep("o", d(11, 26, 19), null, "night");
  const over = sleep("v", d(11, 26, 20), d(11, 26, 20, 10), "nap");
  assert.deepEqual(bedtimeOf([open, over], BIRTH, now), { kind: "started" });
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

  test("up in the night, on the hour the clocks change, the night has started", () => {
    // Eight months old on each.
    for (const [month, day, birth] of [[2, 29, "2025-07-20"], [9, 25, "2026-02-20"]] as const) {
      const waking = sleep("n", d(month, day - 1, 19), d(month, day, 0, 40), "night");
      const now = new Date(d(month, day, 0, 50).getTime() + 3_600_000);
      assert.deepEqual(bedtimeOf([waking], birth, now), { kind: "started" });
    }
  });
});

test("with no night logged there is no hour to count the day from, naps or not", () => {
  assert.deepEqual(bedtimeOf([], BIRTH, d(11, 27, 14)), { kind: "no-wake" });
  assert.deepEqual(bedtimeOf([nap], BIRTH, d(11, 27, 14)), { kind: "no-wake" });
  // A nap running now is not the night.
  assert.deepEqual(bedtimeOf([sleep("r", d(11, 27, 13), null, "nap")], BIRTH, d(11, 27, 14)), { kind: "no-wake" });
});

test("without a birth date there is no routine to count from", () => {
  assert.deepEqual(bedtimeOf([night, nap], null, d(11, 27, 14)), { kind: "needs-birth-date" });
});
