import assert from "node:assert/strict";
import { test } from "vitest";
import { emptyState } from "@/naptap/storage/storage.ts";
import { openSleep, overlappingSleeps, sleepActiveMs, sleepKindFromStart, sleepKindOf } from "./sleep.ts";
import type { LogEntry, SleepEntry } from "../types.ts";
import { createCompletedSleep, resumeSleep, saveSleep, startSleep, stopSleep } from "./test-support.ts";

const now = new Date(2026, 8, 28, 14, 30, 0);

function sleepEntry(state: ReturnType<typeof startSleep>): SleepEntry {
  const entry = openSleep(state);
  assert.ok(entry);
  return entry;
}

test("startSleep still creates an entry when randomUUID is unavailable", () => {
  const original = crypto.randomUUID;
  Object.defineProperty(crypto, "randomUUID", {
    configurable: true,
    value: undefined,
  });
  try {
    assert.equal(typeof crypto.randomUUID, "undefined");
    const state = startSleep(emptyState(), now);
    const sleep = openSleep(state);
    assert.ok(sleep);
    assert.match(sleep.id, /^[0-9a-z]+-[0-9a-z]+$/);
  } finally {
    Object.defineProperty(crypto, "randomUUID", {
      configurable: true,
      value: original,
    });
  }
});

test("startSleep creates one open sleep at now", () => {
  const state = startSleep(emptyState(), now);
  const sleep = openSleep(state);
  assert.ok(sleep);
  assert.equal(sleep.kind, "sleep");
  assert.equal(sleep.startedAt, now.toISOString());
  assert.ok(sleep.endedAt === null);
  assert.equal(state.entries.length, 1);
});

test("a sleep is a nap from 07:00 to 18:59 and a night otherwise, unless the parent chose", () => {
  const at = (hour: number, minute = 0) => new Date(2026, 8, 28, hour, minute).toISOString();
  assert.equal(sleepKindFromStart(at(7)), "nap");
  assert.equal(sleepKindFromStart(at(18, 59)), "nap");
  assert.equal(sleepKindFromStart(at(19)), "night");
  assert.equal(sleepKindFromStart(at(6, 59)), "night");
  assert.equal(sleepKindOf({ startedAt: at(13) }), "nap");
  assert.equal(sleepKindOf({ startedAt: at(13), sleepKind: "night" }), "night");
  assert.equal(sleepKindOf({ startedAt: at(21), sleepKind: "nap" }), "nap");
});

test("a chosen kind is stored on a new sleep, and none is stored when the parent made no choice", () => {
  const started = sleepEntry(startSleep(emptyState(), now, "night"));
  assert.equal(started.sleepKind, "night");
  assert.equal("sleepKind" in sleepEntry(startSleep(emptyState(), now)), false);
  const start = new Date(2026, 8, 28, 12, 0).toISOString();
  const end = new Date(2026, 8, 28, 13, 0).toISOString();
  const [typed] = createCompletedSleep(emptyState(), start, end, now, "", "night").entries;
  assert.equal(typed?.kind === "sleep" && typed.sleepKind, "night");
  const [plain] = createCompletedSleep(emptyState(), start, end, now).entries;
  assert.equal(plain && "sleepKind" in plain, false);
});

test("saving a sleep sets the kind the parent chose and keeps the stored one otherwise", () => {
  const entry: SleepEntry = {
    id: "s",
    kind: "sleep",
    startedAt: new Date(2026, 8, 28, 12, 0).toISOString(),
    endedAt: new Date(2026, 8, 28, 13, 0).toISOString(),
    sleepKind: "night",
    note: "",
  };
  const state = { ...emptyState(), entries: [entry] };
  const kept = saveSleep(state, entry.id, { note: "x", startedAt: entry.startedAt, pauseMs: 0 }, now);
  assert.equal(kept.entries[0].kind === "sleep" && kept.entries[0].sleepKind, "night");
  const changed = saveSleep(state, entry.id, { note: "", startedAt: entry.startedAt, pauseMs: 0, sleepKind: "nap" }, now);
  assert.equal(changed.entries[0].kind === "sleep" && changed.entries[0].sleepKind, "nap");
});

test("startSleep again returns the same state", () => {
  const once = startSleep(emptyState(), now);
  const twice = startSleep(once, now);
  assert.equal(twice, once);
  assert.equal(twice.entries.length, 1);
});

test("stopSleep sets endedAt to now", () => {
  const started = startSleep(emptyState(), now);
  const sleep = sleepEntry(started);
  const later = new Date(2026, 8, 28, 15, 0, 0);
  const stopped = stopSleep(started, sleep.id, later);
  const entry = openSleep(stopped);
  assert.ok(entry === null);
  const completed = stopped.entries[0] as SleepEntry;
  assert.equal(completed.endedAt, later.toISOString());
});

test("resumeSleep reopens a stopped sleep, keeps its start and turns the stop into a pause", () => {
  const started = startSleep(emptyState(), now);
  const sleep = sleepEntry(started);
  const stoppedAt = new Date(2026, 8, 28, 15, 0, 0);
  const stopped = stopSleep(started, sleep.id, stoppedAt);
  const resumedAt = new Date(stoppedAt.getTime() + 7 * 60_000);
  const resumed = resumeSleep(stopped, sleep.id, resumedAt);
  assert.equal(openSleep(resumed)?.id, sleep.id);
  const entry = resumed.entries[0] as SleepEntry;
  assert.equal(entry.startedAt, sleep.startedAt);
  assert.equal(entry.pausedMs, 7 * 60_000);
  // Stopping again and resuming adds to the same pause.
  const again = stopSleep(resumed, sleep.id, new Date(resumedAt.getTime() + 20 * 60_000));
  const twice = resumeSleep(again, sleep.id, new Date(resumedAt.getTime() + 25 * 60_000));
  assert.equal((twice.entries[0] as SleepEntry).pausedMs, 12 * 60_000);
});

test("sleepActiveMs leaves the pause out of the sleep", () => {
  const entry: SleepEntry = {
    id: "s",
    kind: "sleep",
    startedAt: new Date(2026, 8, 28, 14, 0, 0).toISOString(),
    endedAt: new Date(2026, 8, 28, 15, 0, 0).toISOString(),
    pausedMs: 10 * 60_000,
    note: "",
  };
  assert.equal(sleepActiveMs(entry, new Date(2026, 8, 28, 18, 0, 0)), 50 * 60_000);
  assert.equal(sleepActiveMs({ ...entry, endedAt: null }, new Date(2026, 8, 28, 14, 30, 0)), 20 * 60_000);
  assert.equal(sleepActiveMs({ ...entry, pausedMs: 9 * 3_600_000 }, new Date(2026, 8, 28, 18, 0, 0)), 0);
});

test("resumeSleep leaves the log alone while another sleep is open or this one is running", () => {
  const first = startSleep(emptyState(), now);
  const firstId = sleepEntry(first).id;
  const stopped = stopSleep(first, firstId, new Date(2026, 8, 28, 15, 0, 0));
  const later = new Date(2026, 8, 28, 16, 0, 0);
  const second = startSleep(stopped, later);
  assert.equal(resumeSleep(second, firstId, later), second);
  assert.equal(resumeSleep(first, firstId, later), first);
  assert.equal(resumeSleep(first, "missing", later), first);
});

test("createCompletedSleep stores a finished sleep", () => {
  const start = new Date(2026, 8, 28, 10, 0, 0);
  const end = new Date(2026, 8, 28, 11, 0, 0);
  const state = createCompletedSleep(
    emptyState(),
    start.toISOString(),
    end.toISOString(),
    now,
  );
  assert.equal(state.entries.length, 1);
  const entry = state.entries[0] as SleepEntry;
  assert.equal(entry.startedAt, start.toISOString());
  assert.equal(entry.endedAt, end.toISOString());
  assert.equal(entry.note, "");
  assert.ok(openSleep(state) === null);
});

test("createCompletedSleep stores a sleep that starts and ends together", () => {
  const at = new Date(2026, 8, 28, 10, 0, 0);
  const state = createCompletedSleep(
    emptyState(),
    at.toISOString(),
    at.toISOString(),
    now,
  );
  const entry = state.entries[0] as SleepEntry;
  assert.equal(entry.startedAt, at.toISOString());
  assert.equal(entry.endedAt, at.toISOString());
});

test("createCompletedSleep stores a finished sleep beside one still running", () => {
  const open = startSleep(emptyState(), now);
  const next = createCompletedSleep(
    open,
    new Date(2026, 8, 28, 10, 0, 0).toISOString(),
    new Date(2026, 8, 28, 11, 0, 0).toISOString(),
    now,
  );
  assert.equal(next.entries.length, 2);
  assert.equal(next.entries[0], open.entries[0]);
  assert.equal(openSleep(next)?.id, open.entries[0].id);
});

test("createCompletedSleep returns the same state when the end is before the start", () => {
  const state = emptyState();
  const next = createCompletedSleep(
    state,
    new Date(2026, 8, 28, 11, 0, 0).toISOString(),
    new Date(2026, 8, 28, 10, 0, 0).toISOString(),
    now,
  );
  assert.equal(next, state);
});

test("createCompletedSleep returns the same state when the start is after now", () => {
  const state = emptyState();
  const next = createCompletedSleep(
    state,
    new Date(2026, 8, 28, 15, 0, 0).toISOString(),
    new Date(2026, 8, 28, 15, 30, 0).toISOString(),
    now,
  );
  assert.equal(next, state);
});

test("createCompletedSleep returns the same state when the end is after now", () => {
  const state = emptyState();
  const next = createCompletedSleep(
    state,
    new Date(2026, 8, 28, 14, 0, 0).toISOString(),
    new Date(2026, 8, 28, 15, 0, 0).toISOString(),
    now,
  );
  assert.equal(next, state);
});

function done(id: string, startHour: number, endHour: number | null): SleepEntry {
  const at = (hour: number) => new Date(2026, 8, 28, hour, 0, 0).toISOString();
  return { id, kind: "sleep", startedAt: at(startHour), endedAt: endHour === null ? null : at(endHour), note: "" };
}

const hourAt = (hour: number) => new Date(2026, 8, 28, hour, 0, 0).toISOString();
const logOf = (...entries: LogEntry[]) => ({ ...emptyState(), entries });

test("overlappingSleeps finds a sleep whose start was moved back over an earlier one", () => {
  const state = logOf(done("early", 8, 10), done("late", 12, 13));
  const found = overlappingSleeps(state, "late", hourAt(9), hourAt(13), now);
  assert.deepEqual(found.map((entry) => entry.id), ["early"]);
});

test("overlappingSleeps finds a sleep whose end was moved over the next one", () => {
  const state = logOf(done("first", 8, 9), done("next", 10, 11));
  const found = overlappingSleeps(state, "first", hourAt(8), hourAt(10).replace(":00:00", ":30:00"), now);
  assert.deepEqual(found.map((entry) => entry.id), ["next"]);
});

test("overlappingSleeps treats an open sleep as running to now", () => {
  const state = logOf(done("early", 8, 9), done("later", 11, 12));
  assert.deepEqual(
    overlappingSleeps(state, "early", hourAt(8), null, now).map((entry) => entry.id),
    ["later"],
  );
  const open = logOf(done("open", 13, null));
  assert.equal(overlappingSleeps(open, null, hourAt(12), hourAt(14), now).length, 1);
  assert.equal(overlappingSleeps(open, null, hourAt(12), hourAt(13), now).length, 0);
});

test("overlappingSleeps does not count spans that touch", () => {
  const state = logOf(done("a", 8, 9), done("b", 10, 11));
  assert.deepEqual(overlappingSleeps(state, null, hourAt(9), hourAt(10), now), []);
});

test("overlappingSleeps leaves out the sleep itself, other entries and unreadable times, and lists by start", () => {
  const unreadable: SleepEntry = { id: "bad", kind: "sleep", startedAt: "nope", endedAt: null, note: "" };
  const feed: LogEntry = { id: "f", kind: "breast", startedAt: hourAt(8), endedAt: hourAt(9), note: "", segments: [] } as unknown as LogEntry;
  const state = logOf(done("b", 9, 11), done("self", 8, 12), done("a", 8, 9), unreadable, feed);
  assert.deepEqual(
    overlappingSleeps(state, "self", hourAt(8), hourAt(12), now).map((entry) => entry.id),
    ["a", "b"],
  );
  assert.deepEqual(overlappingSleeps(state, null, "nope", null, now), []);
});
