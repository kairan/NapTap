import assert from "node:assert/strict";
import { describe, test } from "vitest";
import { MINUTE_MS, type Reminder } from "@/naptap/domain/reminders.ts";
import type { EventType } from "@/naptap/domain/types.ts";
import {
  DEFAULT_AFTER_MS,
  draftToInput,
  formatClockParts,
  initialReminderDraft,
  isReminderDirty,
  isTimerTarget,
  nextDailyTime,
  parseClockParts,
} from "./reminder-draft.ts";

describe("reminder-draft", () => {
  test("initializes from saved or defaults cleanly", () => {
    assert.deepEqual(initialReminderDraft(undefined), {
      afterOn: false,
      afterMs: DEFAULT_AFTER_MS,
      times: [],
    });
    const saved: Reminder = { target: { kind: "medicine" }, afterMs: 120 * MINUTE_MS, times: ["08:00", "20:00"] };
    assert.deepEqual(initialReminderDraft(saved), {
      afterOn: true,
      afterMs: 120 * MINUTE_MS,
      times: ["08:00", "20:00"],
    });
  });

  test("dirty check ignores daily time order and detects real changes", () => {
    const saved: Reminder = { target: { kind: "medicine" }, afterMs: 180 * MINUTE_MS, times: ["08:00", "20:00"] };
    assert.equal(isReminderDirty(saved, { afterOn: true, afterMs: 180 * MINUTE_MS, times: ["20:00", "08:00"] }), false);
    assert.equal(isReminderDirty(saved, { afterOn: false, afterMs: 180 * MINUTE_MS, times: ["08:00", "20:00"] }), true);
    assert.equal(isReminderDirty(saved, { afterOn: true, afterMs: 120 * MINUTE_MS, times: ["08:00", "20:00"] }), true);
    assert.equal(isReminderDirty(saved, { afterOn: true, afterMs: 180 * MINUTE_MS, times: ["08:00"] }), true);
    assert.equal(isReminderDirty(undefined, { afterOn: false, afterMs: 60 * MINUTE_MS, times: [] }), false);
    assert.equal(isReminderDirty(undefined, { afterOn: true, afterMs: 60 * MINUTE_MS, times: [] }), true);
  });

  test("draftToInput omits afterMs when switched off", () => {
    assert.deepEqual(draftToInput({ afterOn: false, afterMs: 180 * MINUTE_MS, times: ["08:00"] }), {
      times: ["08:00"],
    });
    assert.deepEqual(draftToInput({ afterOn: true, afterMs: 180 * MINUTE_MS, times: [] }), {
      afterMs: 180 * MINUTE_MS,
      times: [],
    });
  });

  test("nextDailyTime picks an unused suggested time", () => {
    assert.equal(nextDailyTime([]), "08:00");
    assert.equal(nextDailyTime(["08:00"]), "20:00");
    assert.equal(nextDailyTime(["08:00", "20:00"]), "12:00");
    assert.equal(nextDailyTime(["08:00", "20:00", "12:00"]), "16:00");
  });

  test("clock parsing and formatting round-trip", () => {
    assert.deepEqual(parseClockParts("08:30"), { hour: 8, minute: 30 });
    assert.deepEqual(parseClockParts("23:59"), { hour: 23, minute: 59 });
    assert.deepEqual(parseClockParts("invalid"), { hour: 8, minute: 0 });
    assert.equal(formatClockParts(8, 5), "08:05");
    assert.equal(formatClockParts(23, 59), "23:59");
  });

  test("isTimerTarget identifies sleep, breast and timed custom types", () => {
    const types: EventType[] = [
      { id: "t1", name: "Banho", icon: "bath", timed: true },
      { id: "t2", name: "Biberão", icon: "bottle", timed: false },
    ];
    assert.equal(isTimerTarget({ kind: "sleep" }, types), true);
    assert.equal(isTimerTarget({ kind: "breast" }, types), true);
    assert.equal(isTimerTarget({ kind: "medicine" }, types), false);
    assert.equal(isTimerTarget({ kind: "diaper" }, types), false);
    assert.equal(isTimerTarget({ kind: "health" }, types), false);
    assert.equal(isTimerTarget({ kind: "custom", typeId: "t1" }, types), true);
    assert.equal(isTimerTarget({ kind: "custom", typeId: "t2" }, types), false);
    assert.equal(isTimerTarget({ kind: "custom", typeId: "missing" }, types), false);
  });
});
