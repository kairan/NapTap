import assert from "node:assert/strict";
import test from "node:test";
import { emptyState } from "./storage.ts";
import {
  activeSide,
  deleteEntry,
  openBreast,
  openSleep,
  pauseBreast,
  saveTimed,
  sideTotals,
  startSide,
  startSleep,
  stopSleep,
} from "./log.ts";
import type { BreastEntry, SleepEntry } from "./types.ts";

const now = new Date(2026, 8, 28, 14, 30, 0);

function sleepEntry(state: ReturnType<typeof startSleep>): SleepEntry {
  const entry = openSleep(state);
  assert.ok(entry);
  return entry;
}

test("startSleep creates one open sleep at now", () => {
  const state = startSleep(emptyState(), now);
  const sleep = openSleep(state);
  assert.ok(sleep);
  assert.equal(sleep.kind, "sleep");
  assert.equal(sleep.startedAt, now.toISOString());
  assert.equal(sleep.endedAt, null);
  assert.equal(state.entries.length, 1);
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
  assert.equal(entry, null);
  const completed = stopped.entries[0] as SleepEntry;
  assert.equal(completed.endedAt, later.toISOString());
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
  assert.equal(entry.endedAt, null);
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

test("deleteEntry removes the sleep", () => {
  const started = startSleep(emptyState(), now);
  const sleep = sleepEntry(started);
  const deleted = deleteEntry(started, sleep.id);
  assert.equal(deleted.entries.length, 0);
  assert.equal(openSleep(deleted), null);
});

function breastEntry(state: ReturnType<typeof startSide>): BreastEntry {
  const entry = openBreast(state);
  assert.ok(entry);
  return entry;
}

test("startSide left creates one session and does not advance the right side", () => {
  const state = startSide(emptyState(), "left", now);
  const breast = breastEntry(state);
  assert.equal(breast.runs.length, 1);
  assert.equal(breast.runs[0].side, "left");
  assert.equal(activeSide(breast), "left");
  const later = new Date(2026, 8, 28, 14, 35, 0);
  const totals = sideTotals(breast, later);
  assert.equal(totals.right, 0);
  assert.equal(totals.left, 5 * 60_000);
});

test("startSide right while the left runs pauses the left and starts the right", () => {
  const leftStart = new Date(2026, 8, 28, 14, 0, 0);
  const switched = new Date(2026, 8, 28, 14, 10, 0);
  const state = startSide(emptyState(), "left", leftStart);
  const breast = breastEntry(state);
  const next = startSide(state, "right", switched);
  const entry = breastEntry(next);
  assert.equal(entry.runs.length, 2);
  assert.equal(entry.runs[0].endedAt, switched.toISOString());
  assert.equal(entry.runs[1].side, "right");
  assert.equal(entry.runs[1].endedAt, null);
  assert.equal(activeSide(entry), "right");
});

test("startSide on the already running side returns the same state", () => {
  const state = startSide(emptyState(), "left", now);
  const again = startSide(state, "left", now);
  assert.equal(again, state);
});

test("startSide does not create a second open breast session", () => {
  const state = startSide(emptyState(), "left", now);
  const switched = startSide(state, "right", new Date(2026, 8, 28, 14, 40, 0));
  assert.equal(switched.entries.length, 1);
  assert.equal(openBreast(switched)?.id, openBreast(state)?.id);
});

test("breast session duration equals the sum of the runs", () => {
  const leftStart = new Date(2026, 8, 28, 14, 0, 0);
  const switched = new Date(2026, 8, 28, 14, 3, 0);
  const rightEnd = new Date(2026, 8, 28, 14, 5, 0);
  let state = startSide(emptyState(), "left", leftStart);
  state = startSide(state, "right", switched);
  const breast = breastEntry(state);
  state = pauseBreast(state, breast.id, rightEnd);
  const entry = breastEntry(state);
  const totals = sideTotals(entry, rightEnd);
  assert.equal(totals.left, 3 * 60_000);
  assert.equal(totals.right, 2 * 60_000);
  assert.equal(totals.left + totals.right, 5 * 60_000);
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
  assert.equal(entry.endedAt, null);
  assert.equal(entry.note, "note");
});

test("saveTimed while both sides are paused sets endedAt to the latest run end", () => {
  const leftStart = new Date(2026, 8, 28, 14, 0, 0);
  const leftEnd = new Date(2026, 8, 28, 14, 5, 0);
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

test("sideTotals reports seven minutes ten seconds on the right only", () => {
  const start = new Date(2026, 8, 28, 13, 0, 0);
  const end = new Date(2026, 8, 28, 13, 7, 10);
  let state = startSide(emptyState(), "right", start);
  const breast = breastEntry(state);
  state = pauseBreast(state, breast.id, end);
  const entry = breastEntry(state);
  const totals = sideTotals(entry, end);
  assert.equal(totals.right, 430_000);
  assert.equal(totals.left, 0);
});
