import assert from "node:assert/strict";
import { afterAll, beforeAll, describe, test } from "vitest";
import { emptyState, parseLog } from "@/naptap/storage/storage.ts";
import { stateAfter } from "./change.ts";
import { removeEventType } from "./log/event-types.ts";
import { setReminder } from "./log/reminders.ts";
import {
  GRACE_MS,
  HORIZON_MS,
  MAX_NOTIFICATIONS,
  dailyInstants,
  dueReminderAt,
  lastEndMs,
  parseReminders,
  reminderProblem,
  upcomingNotifications,
  type Reminder,
} from "./reminders.ts";
import type { EventType, LogEntry, LogState } from "./types.ts";

const H = 60 * 60_000;
const bath: EventType = { id: "bath", name: "Banho", icon: "bath", timed: false };

function withReminders(reminders: Reminder[], entries: LogEntry[] = [], eventTypes: EventType[] = [bath]): LogState {
  return { ...emptyState(), eventTypes, entries, reminders };
}

function sleep(id: string, start: Date, end: Date | null): LogEntry {
  return { id, kind: "sleep", startedAt: start.toISOString(), endedAt: end?.toISOString() ?? null, note: "" };
}

function medicine(id: string, at: Date): LogEntry {
  return { id, kind: "medicine", at: at.toISOString(), name: "", amount: 0, unit: "ml", note: "" };
}

test("a reminder holds whole minutes from 15 minutes to 48 hours, and up to four different times", () => {
  assert.ok(reminderProblem({ afterMs: 15 * 60_000, times: [] }) === null);
  assert.ok(reminderProblem({ afterMs: 48 * H, times: ["08:00", "12:00", "16:00", "20:00"] }) === null);
  assert.equal(reminderProblem({ afterMs: 14 * 60_000, times: [] }), "reminder.problem.after");
  assert.equal(reminderProblem({ afterMs: 48 * H + 60_000, times: [] }), "reminder.problem.after");
  assert.equal(reminderProblem({ afterMs: H + 30_000, times: [] }), "reminder.problem.after");
  assert.equal(reminderProblem({ times: ["8:00"] }), "reminder.problem.times");
  assert.equal(reminderProblem({ times: ["24:00"] }), "reminder.problem.times");
  assert.equal(reminderProblem({ times: ["08:00", "08:00"] }), "reminder.problem.times");
  assert.equal(reminderProblem({ times: ["01:00", "02:00", "03:00", "04:00", "05:00"] }), "reminder.problem.times");
});

test("the saved reminders keep one per type, for a type that exists, and drop what the sheet could not save", () => {
  const parsed = parseReminders(
    [
      {
        target: { kind: "medicine" },
        afterMs: 3 * H,
        times: ["20:00", "08:00"],
        since: { "08:00": "2026-12-04T10:00:00.000Z", "12:00": "2026-12-04T10:00:00.000Z" },
      },
      { target: { kind: "medicine" }, times: ["09:00"] },
      { target: { kind: "custom", typeId: "bath" }, times: ["19:00"] },
      { target: { kind: "custom", typeId: "gone" }, times: ["19:00"] },
      { target: { kind: "diaper" }, afterMs: 60_000, times: [] },
      { target: { kind: "health" }, times: [] },
      { target: { kind: "sleep" }, times: ["7:00"] },
      { target: { kind: "sleep" }, times: ["07:00"], since: { "07:00": "not-a-date" } },
      { target: { kind: "sleep" }, times: ["07:00"], since: { "25:00": "2026-12-04T10:00:00.000Z" } },
      { target: { kind: "nap" }, times: ["07:00"] },
      "junk",
    ],
    [bath],
  );
  assert.deepEqual(parsed, [
    {
      target: { kind: "medicine" },
      afterMs: 3 * H,
      times: ["08:00", "20:00"],
      since: { "08:00": "2026-12-04T10:00:00.000Z" },
    },
    { target: { kind: "custom", typeId: "bath" }, times: ["19:00"] },
  ]);
  assert.deepEqual(parseReminders(undefined, []), []);
});

test("a log saved before reminders reads with none, and one with reminders reads them back", () => {
  assert.deepEqual(parseLog({ version: 1, entries: [] })?.reminders, []);
  const state = withReminders([{ target: { kind: "breast" }, afterMs: 3 * H, times: [] }]);
  assert.deepEqual(parseLog(JSON.parse(JSON.stringify(state)))?.reminders, state.reminders);
});

test("setReminder saves, replaces, removes when nothing is set, and refuses what it cannot hold", () => {
  const empty = withReminders([]);
  const set = setReminder(empty, { kind: "medicine" }, { afterMs: 3 * H, times: ["20:00", "08:00"] });
  assert.equal(set.kind, "changed");
  const saved = stateAfter(empty, set);
  assert.deepEqual(saved.reminders, [{ target: { kind: "medicine" }, afterMs: 3 * H, times: ["08:00", "20:00"] }]);
  assert.deepEqual(setReminder(saved, { kind: "medicine" }, { afterMs: 3 * H, times: ["08:00", "20:00"] }), {
    kind: "unchanged",
  });
  const cleared = setReminder(saved, { kind: "medicine" }, { times: [] });
  assert.equal(cleared.kind, "changed");
  assert.deepEqual(stateAfter(saved, cleared).reminders, []);
  assert.deepEqual(setReminder(empty, { kind: "diaper" }, { times: [] }), { kind: "unchanged" });
  assert.deepEqual(setReminder(empty, { kind: "diaper" }, { afterMs: 5 * 60_000, times: [] }), {
    kind: "refused",
    problem: "reminder.problem.after",
  });
  assert.deepEqual(setReminder(empty, { kind: "custom", typeId: "gone" }, { times: ["08:00"] }), {
    kind: "refused",
    problem: "log.invalid",
  });
});

test("removing a type removes its reminder", () => {
  const state = withReminders([{ target: { kind: "custom", typeId: "bath" }, times: ["19:00"] }]);
  assert.deepEqual(stateAfter(state, removeEventType(state, "bath")).reminders, []);
});

test("after the last one counts from the end of the newest entry, and a running one holds it", () => {
  const now = new Date(2026, 11, 4, 15, 0);
  const done = [sleep("a", new Date(2026, 11, 4, 9, 0), new Date(2026, 11, 4, 10, 0)), sleep("b", new Date(2026, 11, 4, 12, 0), new Date(2026, 11, 4, 13, 30))];
  assert.equal(lastEndMs(done, { kind: "sleep" }, now), new Date(2026, 11, 4, 13, 30).getTime());
  assert.ok(lastEndMs([...done, sleep("c", new Date(2026, 11, 4, 14, 30), null)], { kind: "sleep" }, now) === null);
  assert.ok(lastEndMs(done, { kind: "breast" }, now) === null);

  const state = withReminders([{ target: { kind: "sleep" }, afterMs: 2 * H, times: [] }], done);
  assert.deepEqual(upcomingNotifications(state, now), [
    { at: new Date(2026, 11, 4, 15, 30).getTime(), title: "Sono", body: "Passaram 2h desde o último registo.", tag: "after:sleep" },
  ]);
});

test("an instant counts from its time, and the next log moves the reminder", () => {
  const now = new Date(2026, 11, 4, 20, 5);
  const reminders: Reminder[] = [{ target: { kind: "medicine" }, afterMs: 3 * H, times: [] }];
  const first = withReminders(reminders, [medicine("m1", new Date(2026, 11, 4, 17, 0))]);
  // Due at 20:00, five minutes ago: still sent, because the sender may run late.
  assert.deepEqual(upcomingNotifications(first, now).map((n) => n.at), [new Date(2026, 11, 4, 20, 0).getTime()]);
  const logged = withReminders(reminders, [...first.entries, medicine("m2", new Date(2026, 11, 4, 20, 2))]);
  assert.deepEqual(upcomingNotifications(logged, now).map((n) => n.at), [new Date(2026, 11, 4, 23, 2).getTime()]);
});

test("the list reaches back GRACE_MS and ahead HORIZON_MS, and no further", () => {
  const now = new Date(2026, 11, 4, 12, 0);
  const tooOld = withReminders([{ target: { kind: "medicine" }, afterMs: 3 * H, times: [] }], [
    medicine("m", new Date(now.getTime() - 3 * H - GRACE_MS - 60_000)),
  ]);
  assert.deepEqual(upcomingNotifications(tooOld, now), []);
  const daily = upcomingNotifications(withReminders([{ target: { kind: "custom", typeId: "bath" }, times: ["11:45", "19:00"] }]), now);
  // 11:45 today is within the grace, then each day to a week ahead.
  assert.equal(daily[0].at, new Date(2026, 11, 4, 11, 45).getTime());
  assert.ok(daily.every((n) => n.at >= now.getTime() - GRACE_MS && n.at <= now.getTime() + HORIZON_MS));
  assert.equal(daily.length, 15);
  assert.deepEqual(daily[0], { at: daily[0].at, title: "Banho", body: "Lembrete: 11:45.", tag: "daily:type:bath:11:45" });
});

test("the list is in time order, in the log's language, and capped", () => {
  const now = new Date(2026, 11, 4, 0, 0);
  const english = { ...withReminders([{ target: { kind: "breast" }, times: ["06:00"] }]), locale: "en" as const };
  assert.deepEqual(upcomingNotifications(english, now)[0], {
    at: new Date(2026, 11, 4, 6, 0).getTime(),
    title: "Feed",
    body: "Your 06:00 reminder.",
    tag: "daily:breast:06:00",
  });
  const types: EventType[] = Array.from({ length: 12 }, (_, i) => ({ id: `t${i}`, name: `T${i}`, icon: "star", timed: false }));
  const many = withReminders(
    types.map((type) => ({ target: { kind: "custom", typeId: type.id }, times: ["06:00", "12:00", "18:00", "23:00"] })),
    [],
    types,
  );
  const list = upcomingNotifications(many, now);
  assert.equal(list.length, MAX_NOTIFICATIONS);
  assert.ok(list.every((n, i) => i === 0 || list[i - 1].at <= n.at));
});

describe("on the days the clocks change in Europe/Lisbon", () => {
  let zone: string | undefined;
  beforeAll(() => {
    zone = process.env.TZ;
    process.env.TZ = "Europe/Lisbon";
  });
  afterAll(() => {
    process.env.TZ = zone;
  });

  test("a daily time falls on the wall clock each day, and once on each day", () => {
    const spring = dailyInstants("08:00", new Date(2026, 2, 28, 12), new Date(2026, 2, 30, 12));
    assert.deepEqual(spring.map((at) => new Date(at).toISOString()), [
      "2026-03-28T08:00:00.000Z",
      "2026-03-29T07:00:00.000Z",
      "2026-03-30T07:00:00.000Z",
    ]);
    const autumn = dailyInstants("01:30", new Date(2026, 9, 24, 12), new Date(2026, 9, 26, 12));
    assert.equal(autumn.length, 3);
    assert.ok(autumn.every((at) => new Date(at).getHours() === 1 && new Date(at).getMinutes() === 30));
  });

  test("a time the clock skips comes out as far past the gap as it was into it", () => {
    const [at] = dailyInstants("01:30", new Date(2026, 2, 29, 0), new Date(2026, 2, 29, 0));
    assert.equal(new Date(at).toISOString(), "2026-03-29T01:30:00.000Z");
    assert.deepEqual([new Date(at).getHours(), new Date(at).getMinutes()], [2, 30]);
  });

  test("after the last one is elapsed time across the change", () => {
    const end = new Date("2026-10-25T00:30:00Z");
    const state = withReminders([{ target: { kind: "sleep" }, afterMs: 2 * H, times: [] }], [
      sleep("s", new Date("2026-10-24T23:00:00Z"), end),
    ]);
    const [due] = upcomingNotifications(state, new Date("2026-10-25T01:00:00Z"));
    assert.equal(due.at, end.getTime() + 2 * H);
  });

  test("dueReminderAt crosses midnight and handles skipped (23h) and repeated (25h) hours", () => {
    // 23-hour day (2026-03-29): 21:00 missed on 2026-03-28 stays due at 00:01 on 2026-03-29.
    const nightRule: Reminder = {
      target: { kind: "medicine" },
      times: ["21:00"],
      since: { "21:00": new Date(2026, 2, 28, 12, 0).toISOString() },
    };
    const expectedPrev = new Date(2026, 2, 28, 21, 0).getTime();
    assert.equal(dueReminderAt(nightRule, [], new Date(2026, 2, 28, 23, 59)), expectedPrev);
    assert.equal(dueReminderAt(nightRule, [], new Date(2026, 2, 29, 0, 1)), expectedPrev);
    assert.ok(
      dueReminderAt(nightRule, [medicine("m1", new Date(2026, 2, 29, 0, 5))], new Date(2026, 2, 29, 0, 6)) === null,
    );

    // Skipped hour on 2026-03-29: 01:30 maps to 02:30 WEST (01:30Z).
    const skipRule: Reminder = {
      target: { kind: "medicine" },
      times: ["01:30"],
      since: { "01:30": new Date("2026-03-28T12:00:00Z").toISOString() },
    };
    assert.ok(dueReminderAt(skipRule, [], new Date("2026-03-29T01:29:00Z")) === null);
    assert.equal(
      dueReminderAt(skipRule, [], new Date("2026-03-29T01:30:00Z")),
      Date.parse("2026-03-29T01:30:00Z"),
    );

    // 25-hour day (2026-10-25): 01:30 repeats (00:30Z WEST and 01:30Z WET).
    // Fires on the first pass (00:30Z); logging between passes clears it so the second pass does not re-trigger.
    const repeatRule: Reminder = {
      target: { kind: "medicine" },
      times: ["01:30"],
      since: { "01:30": new Date("2026-10-24T12:00:00Z").toISOString() },
    };
    const firstPass = Date.parse("2026-10-25T00:30:00Z");
    assert.ok(dueReminderAt(repeatRule, [], new Date("2026-10-25T00:29:00Z")) === null);
    assert.equal(dueReminderAt(repeatRule, [], new Date("2026-10-25T00:30:00Z")), firstPass);
    assert.equal(dueReminderAt(repeatRule, [], new Date("2026-10-25T01:30:00Z")), firstPass);
    const loggedBetween = [medicine("m2", new Date("2026-10-25T00:45:00Z"))];
    assert.ok(dueReminderAt(repeatRule, loggedBetween, new Date("2026-10-25T01:30:00Z")) === null);

    // Crossing midnight into the 25-hour day keeps yesterday's missed 21:00 due.
    const autumnEvening: Reminder = {
      target: { kind: "medicine" },
      times: ["21:00"],
      since: { "21:00": new Date("2026-10-24T12:00:00Z").toISOString() },
    };
    assert.equal(
      dueReminderAt(autumnEvening, [], new Date("2026-10-24T23:05:00Z")),
      new Date(2026, 9, 24, 21, 0).getTime(),
    );
  });
});

describe("dueReminderAt", () => {
  test("after-last is due once the interval has elapsed, and clears while running or after a newer log", () => {
    const rule: Reminder = { target: { kind: "sleep" }, afterMs: 30 * 60_000, times: [] };
    const start = new Date(2026, 8, 28, 13, 30);
    const end = new Date(2026, 8, 28, 14, 0);
    const ended = [sleep("s1", start, end)];

    assert.ok(dueReminderAt(rule, [], new Date(2026, 8, 28, 14, 40)) === null);
    assert.ok(dueReminderAt(rule, ended, new Date(2026, 8, 28, 14, 29)) === null);
    assert.equal(dueReminderAt(rule, ended, new Date(2026, 8, 28, 14, 30)), new Date(2026, 8, 28, 14, 30).getTime());
    assert.ok(
      dueReminderAt(rule, [...ended, sleep("s2", new Date(2026, 8, 28, 14, 35), null)], new Date(2026, 8, 28, 14, 40)) === null,
    );
  });

  test("daily time stays due past midnight until a newer log, and editing another time keeps an already-due time due", () => {
    const savedAt = new Date(2026, 8, 28, 7, 0).toISOString();
    const rule: Reminder = {
      target: { kind: "medicine" },
      times: ["08:00", "20:00"],
      since: { "08:00": savedAt, "20:00": savedAt },
    };
    assert.ok(dueReminderAt(rule, [], new Date(2026, 8, 28, 7, 59)) === null);
    assert.equal(dueReminderAt(rule, [], new Date(2026, 8, 28, 8, 0)), new Date(2026, 8, 28, 8, 0).getTime());

    const morningDose = medicine("m1", new Date(2026, 8, 28, 8, 15));
    assert.ok(dueReminderAt(rule, [morningDose], new Date(2026, 8, 28, 14, 0)) === null);
    assert.equal(dueReminderAt(rule, [morningDose], new Date(2026, 8, 28, 20, 0)), new Date(2026, 8, 28, 20, 0).getTime());

    // Crossing midnight without logging keeps 20:00 due; logging at 00:05 clears it.
    assert.equal(dueReminderAt(rule, [morningDose], new Date(2026, 8, 29, 0, 1)), new Date(2026, 8, 28, 20, 0).getTime());
    const nightDose = medicine("m2", new Date(2026, 8, 29, 0, 5));
    assert.ok(dueReminderAt(rule, [morningDose, nightDose], new Date(2026, 8, 29, 0, 6)) === null);

    // Adding an 08:00 reminder at 14:00 does not fire immediately; it fires tomorrow at 08:00.
    const addedLate = setReminder(withReminders([]), { kind: "medicine" }, { times: ["08:00"] }, new Date(2026, 8, 28, 14, 0));
    const lateState = stateAfter(withReminders([]), addedLate);
    const lateRule = lateState.reminders[0]!;
    assert.ok(dueReminderAt(lateRule, [], new Date(2026, 8, 28, 14, 0)) === null);
    assert.ok(dueReminderAt(lateRule, [], new Date(2026, 8, 29, 7, 59)) === null);
    assert.equal(dueReminderAt(lateRule, [], new Date(2026, 8, 29, 8, 0)), new Date(2026, 8, 29, 8, 0).getTime());

    // Adding a second time (20:00) at 09:30 while 08:00 is already due keeps 08:00 due.
    const addedSecond = setReminder(lateState, { kind: "medicine" }, { times: ["08:00", "20:00"] }, new Date(2026, 8, 29, 9, 30));
    const secondState = stateAfter(lateState, addedSecond);
    const secondRule = secondState.reminders[0]!;
    assert.equal(secondRule.since?.["08:00"], lateRule.since?.["08:00"]);
    assert.equal(secondRule.since?.["20:00"], new Date(2026, 8, 29, 9, 30).toISOString());
    assert.equal(dueReminderAt(secondRule, [], new Date(2026, 8, 29, 9, 30)), new Date(2026, 8, 29, 8, 0).getTime());

    // A future `since` stamp (clock jumped back) does not silence today's daily reminder.
    const futureStamped: Reminder = {
      target: { kind: "medicine" },
      times: ["08:00"],
      since: { "08:00": new Date(2026, 8, 30, 12, 0).toISOString() },
    };
    assert.equal(dueReminderAt(futureStamped, [], new Date(2026, 8, 29, 9, 0)), new Date(2026, 8, 29, 8, 0).getTime());
  });

  test("a reminder with both after-last and daily times returns the latest passed due instant", () => {
    const rule: Reminder = {
      target: { kind: "medicine" },
      afterMs: 2 * H,
      times: ["14:00"],
      since: { "14:00": new Date(2026, 8, 28, 10, 0).toISOString() },
    };
    const entries = [medicine("m1", new Date(2026, 8, 28, 12, 30))];
    // At 14:15, only the 14:00 daily time has passed (after-last is 14:30).
    assert.equal(dueReminderAt(rule, entries, new Date(2026, 8, 28, 14, 15)), new Date(2026, 8, 28, 14, 0).getTime());
    // At 14:40, after-last (14:30) is newer than 14:00.
    assert.equal(dueReminderAt(rule, entries, new Date(2026, 8, 28, 14, 40)), new Date(2026, 8, 28, 14, 30).getTime());
  });
});
