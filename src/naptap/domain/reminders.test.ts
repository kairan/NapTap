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
  isReminderDue,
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
      { target: { kind: "medicine" }, afterMs: 3 * H, times: ["20:00", "08:00"] },
      { target: { kind: "medicine" }, times: ["09:00"] },
      { target: { kind: "custom", typeId: "bath" }, times: ["19:00"] },
      { target: { kind: "custom", typeId: "gone" }, times: ["19:00"] },
      { target: { kind: "diaper" }, afterMs: 60_000, times: [] },
      { target: { kind: "health" }, times: [] },
      { target: { kind: "sleep" }, times: ["7:00"] },
      { target: { kind: "nap" }, times: ["07:00"] },
      "junk",
    ],
    [bath],
  );
  assert.deepEqual(parsed, [
    { target: { kind: "medicine" }, afterMs: 3 * H, times: ["08:00", "20:00"] },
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
  assert.deepEqual(daily[0], { at: daily[0].at, title: "Banho", body: "Lembrete das 11:45.", tag: "daily:type:bath:11:45" });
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
});

describe("isReminderDue", () => {
  test("after-last is due once the interval has elapsed, and clears while running or after a newer log", () => {
    const rule: Reminder = { target: { kind: "sleep" }, afterMs: 30 * 60_000, times: [] };
    const start = new Date(2026, 8, 28, 13, 30);
    const end = new Date(2026, 8, 28, 14, 0);
    const ended = [sleep("s1", start, end)];

    assert.equal(isReminderDue(rule, [], new Date(2026, 8, 28, 14, 40)), false);
    assert.equal(isReminderDue(rule, ended, new Date(2026, 8, 28, 14, 29)), false);
    assert.equal(isReminderDue(rule, ended, new Date(2026, 8, 28, 14, 30)), true);
    assert.equal(isReminderDue(rule, [...ended, sleep("s2", new Date(2026, 8, 28, 14, 35), null)], new Date(2026, 8, 28, 14, 40)), false);
  });

  test("daily time is due once passed today without a log since, and clears after logging", () => {
    const rule: Reminder = { target: { kind: "medicine" }, times: ["08:00", "20:00"] };
    assert.equal(isReminderDue(rule, [], new Date(2026, 8, 28, 7, 59)), false);
    assert.equal(isReminderDue(rule, [], new Date(2026, 8, 28, 8, 0)), true);

    const morningDose: LogEntry = {
      id: "m1",
      kind: "medicine",
      at: new Date(2026, 8, 28, 8, 15).toISOString(),
      name: "Vitamina D",
      amount: 2,
      unit: "drops",
      note: "",
    };
    assert.equal(isReminderDue(rule, [morningDose], new Date(2026, 8, 28, 14, 0)), false);
    assert.equal(isReminderDue(rule, [morningDose], new Date(2026, 8, 28, 20, 0)), true);
  });
});
