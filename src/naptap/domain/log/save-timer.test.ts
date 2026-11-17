import assert from "node:assert/strict";
import { test } from "vitest";
import { emptyState } from "@/naptap/storage/storage.ts";
import { openBreast, saveFeed } from "./breast.ts";
import { openSleep, saveSleep } from "./sleep.ts";
import type { BreastEntry, SleepEntry } from "../types.ts";
import { pauseBreast, saveCustomTimer, saveTimed, startSide, startSleep, stopSleep } from "./test-support.ts";

const now = new Date(2026, 8, 28, 14, 30, 0);

function sleepEntry(state: ReturnType<typeof startSleep>): SleepEntry {
  const entry = openSleep(state);
  assert.ok(entry);
  return entry;
}

function breastEntry(state: ReturnType<typeof startSide>): BreastEntry {
  const entry = openBreast(state);
  assert.ok(entry);
  return entry;
}

test("saveTimed sets a sleep's pause, refuses one longer than the sleep, and a zero pause clears it", () => {
  const started = startSleep(emptyState(), now);
  const sleep = sleepEntry(started);
  const end = new Date(2026, 8, 28, 15, 0, 0);
  const stopped = stopSleep(started, sleep.id, end);
  const input = { note: "", startedAt: sleep.startedAt, endedAt: end.toISOString() };
  const paused = saveTimed(stopped, sleep.id, { ...input, pauseMs: 5 * 60_000 }, end);
  assert.equal((paused.entries[0] as SleepEntry).pausedMs, 5 * 60_000);
  const kept = saveTimed(paused, sleep.id, input, end);
  assert.equal((kept.entries[0] as SleepEntry).pausedMs, 5 * 60_000);
  // Not fitted to the sleep behind the parent's back: refused, with the reason.
  assert.deepEqual(
    saveSleep(paused, sleep.id, { ...input, pauseMs: 99 * 3_600_000 }, end),
    { kind: "refused", problem: "form.pauseTooLong" },
  );
  const cleared = saveTimed(paused, sleep.id, { ...input, pauseMs: 0 }, end);
  assert.equal("pausedMs" in (cleared.entries[0] as SleepEntry), false);
});

test("saveTimed keeps the previous start when the new start is in the future", () => {
  const started = startSleep(emptyState(), now);
  const sleep = sleepEntry(started);
  const future = new Date(2026, 8, 28, 15, 0, 0);
  const saved = saveTimed(
    started,
    sleep.id,
    { note: "", startedAt: future.toISOString() },
    now,
  );
  const entry = saved.entries[0] as SleepEntry;
  assert.equal(entry.startedAt, now.toISOString());
});

test("saveTimed keeps the previous start when the new start is after the end", () => {
  const started = startSleep(emptyState(), now);
  const sleep = sleepEntry(started);
  const end = new Date(2026, 8, 28, 15, 0, 0);
  const stopped = stopSleep(started, sleep.id, end);
  const afterEnd = new Date(2026, 8, 28, 15, 30, 0);
  const saved = saveTimed(
    stopped,
    sleep.id,
    { note: "", startedAt: afterEnd.toISOString() },
    end,
  );
  const entry = saved.entries[0] as SleepEntry;
  assert.equal(entry.startedAt, now.toISOString());
});

test("saveTimed stores a trimmed note cut at 3000 characters and leaves an open sleep open", () => {
  const started = startSleep(emptyState(), now);
  const sleep = sleepEntry(started);
  const note = `  ${"x".repeat(3100)}  `;
  const saved = saveTimed(
    started,
    sleep.id,
    { note, startedAt: sleep.startedAt },
    now,
  );
  const entry = saved.entries[0] as SleepEntry;
  assert.equal(entry.note.length, 3000);
  assert.equal(entry.note, "x".repeat(3000));
  assert.ok(entry.endedAt === null);
});

test("saveTimed keeps a start moved ten minutes earlier", () => {
  const started = startSleep(emptyState(), now);
  const sleep = sleepEntry(started);
  const earlier = new Date(2026, 8, 28, 14, 20, 0);
  const saved = saveTimed(
    started,
    sleep.id,
    { note: "", startedAt: earlier.toISOString() },
    now,
  );
  const entry = saved.entries[0] as SleepEntry;
  assert.equal(entry.startedAt, earlier.toISOString());
  assert.equal(
    now.getTime() - new Date(entry.startedAt).getTime(),
    10 * 60_000,
  );
});

test("saveTimed stores a later end on a finished sleep", () => {
  const started = startSleep(emptyState(), now);
  const sleep = sleepEntry(started);
  const end = new Date(2026, 8, 28, 15, 0, 0);
  const stopped = stopSleep(started, sleep.id, end);
  const later = new Date(2026, 8, 28, 15, 20, 0);
  const saved = saveTimed(
    stopped,
    sleep.id,
    { note: "", startedAt: sleep.startedAt, endedAt: later.toISOString() },
    later,
  );
  const entry = saved.entries[0] as SleepEntry;
  assert.equal(entry.startedAt, now.toISOString());
  assert.equal(entry.endedAt, later.toISOString());
});

test("saveTimed keeps the previous end when the new end is before the start", () => {
  const started = startSleep(emptyState(), now);
  const sleep = sleepEntry(started);
  const end = new Date(2026, 8, 28, 15, 0, 0);
  const stopped = stopSleep(started, sleep.id, end);
  const beforeStart = new Date(2026, 8, 28, 14, 0, 0);
  const saved = saveTimed(
    stopped,
    sleep.id,
    { note: "", startedAt: sleep.startedAt, endedAt: beforeStart.toISOString() },
    end,
  );
  const entry = saved.entries[0] as SleepEntry;
  assert.equal(entry.endedAt, end.toISOString());
});

test("saveTimed keeps the previous end when the new end is in the future", () => {
  const started = startSleep(emptyState(), now);
  const sleep = sleepEntry(started);
  const end = new Date(2026, 8, 28, 15, 0, 0);
  const stopped = stopSleep(started, sleep.id, end);
  const future = new Date(2026, 8, 28, 16, 0, 0);
  const saved = saveTimed(
    stopped,
    sleep.id,
    { note: "", startedAt: sleep.startedAt, endedAt: future.toISOString() },
    end,
  );
  const entry = saved.entries[0] as SleepEntry;
  assert.equal(entry.endedAt, end.toISOString());
});

test("saveTimed while a side runs leaves endedAt null", () => {
  const state = startSide(emptyState(), "left", now);
  const breast = breastEntry(state);
  const saved = saveTimed(
    state,
    breast.id,
    { note: "note", startedAt: breast.startedAt },
    now,
  );
  const entry = saved.entries[0] as BreastEntry;
  assert.ok(entry.endedAt === null);
  assert.equal(entry.note, "note");
});

test("saveTimed while both sides are paused sets endedAt to the latest run end", () => {
  const leftStart = new Date(2026, 8, 28, 14, 0, 0);
  const rightStart = new Date(2026, 8, 28, 14, 5, 0);
  const rightEnd = new Date(2026, 8, 28, 14, 12, 0);
  let state = startSide(emptyState(), "left", leftStart);
  const breast = breastEntry(state);
  state = startSide(state, "right", rightStart);
  state = pauseBreast(state, breast.id, rightEnd);
  const entry = breastEntry(state);
  const saved = saveTimed(
    state,
    breast.id,
    { note: "", startedAt: entry.startedAt },
    rightEnd,
  );
  const completed = saved.entries[0] as BreastEntry;
  assert.equal(completed.endedAt, rightEnd.toISOString());
  assert.equal(completed.runs.every((run) => run.endedAt !== null), true);
});

test("saveTimed pauseMs after the last run becomes the session end", () => {
  const start = new Date(2026, 8, 28, 14, 0, 0);
  const paused = new Date(2026, 8, 28, 14, 2, 0);
  const now = new Date(2026, 8, 28, 14, 8, 0);
  let state = startSide(emptyState(), "left", start);
  const breast = breastEntry(state);
  state = pauseBreast(state, breast.id, paused);
  const saved = saveTimed(
    state,
    breast.id,
    { note: "", startedAt: breast.startedAt, pauseMs: 2 * 60_000 },
    now,
  );
  const completed = saved.entries[0] as BreastEntry;
  assert.equal(completed.endedAt, new Date(2026, 8, 28, 14, 4, 0).toISOString());
});

test("saveTimed refuses a feed start after the end of its first side", () => {
  const at = (hour: number, minute: number) => new Date(2026, 8, 28, hour, minute, 0).toISOString();
  const feed: BreastEntry = {
    id: "b1",
    kind: "breast",
    startedAt: at(10, 0),
    endedAt: at(10, 20),
    runs: [
      { side: "left", startedAt: at(10, 0), endedAt: at(10, 5) },
      { side: "right", startedAt: at(10, 10), endedAt: at(10, 20) },
    ],
    note: "",
  };
  const state = { ...emptyState(), entries: [feed] };
  // Refused as a whole, with the reason: the note is not saved with the old start kept.
  assert.deepEqual(
    saveFeed(state, "b1", { note: "n", startedAt: at(10, 15) }, now),
    { kind: "refused", problem: "form.breastStart" },
  );
  const earlier = saveTimed(state, "b1", { note: "", startedAt: at(10, 3) }, now);
  const moved = earlier.entries[0] as BreastEntry;
  assert.equal(moved.startedAt, at(10, 3));
  assert.equal(moved.runs[0].startedAt, at(10, 3));
  // A paused feed (first side finished, second not started) has the same limit.
  const paused: BreastEntry = {
    ...feed,
    endedAt: null,
    runs: [{ side: "left", startedAt: at(10, 0), endedAt: at(10, 5) }],
  };
  const pausedSaved = saveTimed(
    { ...emptyState(), entries: [paused] },
    "b1",
    { note: "", startedAt: at(10, 15) },
    now,
  );
  assert.equal((pausedSaved.entries[0] as BreastEntry).startedAt, at(10, 0));
});

test("saveTimed and saveCustomTimer keep an unchanged start or end that is ahead of the clock", () => {
  const ahead = new Date(now.getTime() + 60 * 60_000).toISOString();
  const aheadEnd = new Date(now.getTime() + 90 * 60_000).toISOString();
  const sleep: SleepEntry = { id: "s", kind: "sleep", startedAt: ahead, endedAt: aheadEnd, note: "" };
  const timer = {
    id: "c",
    kind: "custom" as const,
    mode: "timer" as const,
    typeId: "t1",
    startedAt: ahead,
    endedAt: aheadEnd,
    note: "",
  };
  const state = {
    ...emptyState(),
    eventTypes: [{ id: "t1", name: "Banho", icon: "star" as const, timed: true }],
    entries: [sleep, timer],
  };
  const saved = saveTimed(state, "s", { note: "n", startedAt: ahead, endedAt: aheadEnd }, now);
  const savedSleep = saved.entries[0] as SleepEntry;
  assert.equal(savedSleep.startedAt, ahead);
  assert.equal(savedSleep.endedAt, aheadEnd);
  assert.equal(savedSleep.note, "n");
  const savedTimer = saveCustomTimer(state, "c", { note: "n", startedAt: ahead, endedAt: aheadEnd }, now)
    .entries[1] as typeof timer;
  assert.equal(savedTimer.startedAt, ahead);
  assert.equal(savedTimer.endedAt, aheadEnd);
  assert.equal(savedTimer.note, "n");
  const feed: BreastEntry = {
    id: "b",
    kind: "breast",
    startedAt: ahead,
    endedAt: aheadEnd,
    runs: [{ side: "left", startedAt: ahead, endedAt: aheadEnd }],
    note: "",
  };
  const savedFeed = saveTimed({ ...emptyState(), entries: [feed] }, "b", { note: "n", startedAt: ahead }, now)
    .entries[0] as BreastEntry;
  assert.equal(savedFeed.startedAt, ahead);
  assert.deepEqual(savedFeed.runs, feed.runs);
  assert.equal(savedFeed.note, "n");
});
