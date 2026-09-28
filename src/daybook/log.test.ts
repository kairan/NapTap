import assert from "node:assert/strict";
import test from "node:test";
import { emptyState } from "./storage.ts";
import {
  deleteEntry,
  openSleep,
  saveTimed,
  startSleep,
  stopSleep,
} from "./log.ts";
import type { SleepEntry } from "./types.ts";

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
