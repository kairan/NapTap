import assert from "node:assert/strict";
import { test } from "vitest";
import { emptyState } from "@/daybook/storage/storage.ts";
import {
  activeSide,
  addEventType,
  breastTimesProblem,
  createCompletedBreast,
  createCompletedSleep,
  rewriteBreast,
  createCompletedCustomTimer,
  createCustomEntry,
  createInstant,
  deleteEntry,
  openBreast,
  openSleep,
  continueSide,
  pauseBreast,
  pauseDurationMs,
  removeEventType,
  resumeCustomTimer,
  resumeSleep,
  saveBaby,
  saveCustomTimer,
  startCustomTimer,
  stopCustomTimer,
  saveTimed,
  setLocale,
  sideTotals,
  sleepActiveMs,
  startSide,
  startSleep,
  stopBreast,
  stopSleep,
  updateCustomEntry,
  updateEventType,
  updateInstant,
  eventTypeUpdateCost,
  hasRunningTimer,
  runningTimer,
} from "./log.ts";
import type { BreastEntry, MedicineEntry, SleepEntry } from "./types.ts";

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

test("saveTimed sets a sleep's pause within its length, and a zero pause clears it", () => {
  const started = startSleep(emptyState(), now);
  const sleep = sleepEntry(started);
  const end = new Date(2026, 8, 28, 15, 0, 0);
  const stopped = stopSleep(started, sleep.id, end);
  const input = { note: "", startedAt: sleep.startedAt, endedAt: end.toISOString() };
  const paused = saveTimed(stopped, sleep.id, { ...input, pauseMs: 5 * 60_000 }, end);
  assert.equal((paused.entries[0] as SleepEntry).pausedMs, 5 * 60_000);
  const kept = saveTimed(paused, sleep.id, input, end);
  assert.equal((kept.entries[0] as SleepEntry).pausedMs, 5 * 60_000);
  const clamped = saveTimed(paused, sleep.id, { ...input, pauseMs: 99 * 3_600_000 }, end);
  const span = end.getTime() - Date.parse(sleep.startedAt);
  assert.equal((clamped.entries[0] as SleepEntry).pausedMs, span);
  const cleared = saveTimed(paused, sleep.id, { ...input, pauseMs: 0 }, end);
  assert.equal("pausedMs" in (cleared.entries[0] as SleepEntry), false);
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

test("resumeCustomTimer reopens a stopped timer unless that type already has one open", () => {
  const typed = addEventType(emptyState(), { name: "Passeio", icon: "baby", timed: true });
  const typeId = typed.eventTypes[0]?.id;
  assert.ok(typeId);
  const started = startCustomTimer(typed, typeId, now);
  const first = started.entries[0];
  assert.ok(first);
  const stopped = stopCustomTimer(started, first.id, new Date(2026, 8, 28, 15, 0, 0));
  const resumed = resumeCustomTimer(stopped, first.id);
  assert.ok((resumed.entries[0] as { endedAt: string | null }).endedAt === null);
  const again = startCustomTimer(stopped, typeId, new Date(2026, 8, 28, 16, 0, 0));
  assert.equal(resumeCustomTimer(again, first.id), again);
});

test("continueSide reopens a finished breast session on the chosen side", () => {
  const started = startSide(emptyState(), "left", now);
  const breast = openBreast(started);
  assert.ok(breast);
  const stopped = stopBreast(started, breast.id, new Date(2026, 8, 28, 15, 0, 0));
  const resumed = continueSide(stopped, breast.id, "right", new Date(2026, 8, 28, 15, 5, 0));
  assert.equal(openBreast(resumed)?.id, breast.id);
  assert.equal(activeSide(openBreast(resumed) as BreastEntry), "right");
});

test("the time between stopping a mamada and resuming it is Pausa, not feeding time", () => {
  const started = startSide(emptyState(), "left", new Date(2026, 8, 28, 14, 0, 0));
  const breast = openBreast(started);
  assert.ok(breast);
  const stopped = stopBreast(started, breast.id, new Date(2026, 8, 28, 14, 10, 0));
  const resumed = continueSide(stopped, breast.id, "left", new Date(2026, 8, 28, 14, 15, 0));
  const finished = stopBreast(resumed, breast.id, new Date(2026, 8, 28, 14, 20, 0));
  const entry = finished.entries[0] as BreastEntry;
  const end = new Date(2026, 8, 28, 14, 30, 0);
  assert.equal(sideTotals(entry, end).left, 15 * 60_000);
  assert.equal(pauseDurationMs(entry, end), 5 * 60_000);
});

test("stopBreast closes the open run and sets endedAt", () => {
  const started = startSide(emptyState(), "left", now);
  const breast = openBreast(started);
  assert.ok(breast);
  const later = new Date(2026, 8, 28, 15, 0, 0);
  const stopped = stopBreast(started, breast.id, later);
  assert.ok(openBreast(stopped) === null);
  const completed = stopped.entries[0] as BreastEntry;
  assert.ok(completed.endedAt);
  assert.equal(completed.runs.every((run) => run.endedAt !== null), true);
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

test("createCompletedSleep returns the same state when a sleep is already open", () => {
  const open = startSleep(emptyState(), now);
  const next = createCompletedSleep(
    open,
    new Date(2026, 8, 28, 10, 0, 0).toISOString(),
    new Date(2026, 8, 28, 11, 0, 0).toISOString(),
    now,
  );
  assert.equal(next, open);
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

test("deleteEntry removes the sleep", () => {
  const started = startSleep(emptyState(), now);
  const sleep = sleepEntry(started);
  const deleted = deleteEntry(started, sleep.id);
  assert.equal(deleted.entries.length, 0);
  assert.ok(openSleep(deleted) === null);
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
  const next = startSide(state, "right", switched);
  const entry = breastEntry(next);
  assert.equal(entry.runs.length, 2);
  assert.equal(entry.runs[0].endedAt, switched.toISOString());
  assert.equal(entry.runs[1].side, "right");
  assert.ok(entry.runs[1].endedAt === null);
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

test("pauseDurationMs stays at the gap after the last run when the clock moves", () => {
  const leftStart = new Date(2026, 8, 28, 14, 0, 0);
  const switched = new Date(2026, 8, 28, 14, 3, 0);
  const rightEnd = new Date(2026, 8, 28, 14, 5, 0);
  const later = new Date(2026, 8, 28, 14, 15, 0);
  let state = startSide(emptyState(), "left", leftStart);
  state = startSide(state, "right", switched);
  const breast = breastEntry(state);
  state = pauseBreast(state, breast.id, rightEnd);
  const paused = breastEntry(state);
  assert.equal(pauseDurationMs(paused, rightEnd), 0);
  assert.equal(pauseDurationMs(paused, later), 0);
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

const today = new Date(2026, 8, 28, 12, 0);

test("createInstant saves Vitamina D at two drops and 13:53", () => {
  const at = new Date(2026, 8, 28, 13, 53, 0);
  const savedAt = new Date(2026, 8, 28, 14, 0, 0);
  const state = createInstant(
    emptyState(),
    {
      kind: "medicine",
      name: "Vitamina D",
      amount: 2,
      unit: "drops",
      at: at.toISOString(),
      note: "",
    },
    savedAt,
  );
  assert.equal(state.entries.length, 1);
  const entry = state.entries[0] as MedicineEntry;
  assert.equal(entry.kind, "medicine");
  assert.equal(entry.name, "Vitamina D");
  assert.equal(entry.amount, 2);
  assert.equal(entry.unit, "drops");
  assert.equal(entry.at, at.toISOString());
});

test("updateInstant keeps the same medicine id", () => {
  const at = new Date(2026, 8, 28, 13, 53, 0);
  const created = createInstant(
    emptyState(),
    {
      kind: "medicine",
      name: "Vitamina D",
      amount: 2,
      unit: "drops",
      at: at.toISOString(),
      note: "",
    },
    at,
  );
  const id = created.entries[0].id;
  const next = updateInstant(
    created,
    id,
    {
      kind: "medicine",
      name: "Ferro",
      amount: 1,
      unit: "ml",
      at: at.toISOString(),
      note: "",
    },
    at,
  );
  const entry = next.entries[0] as MedicineEntry;
  assert.equal(entry.id, id);
  assert.equal(entry.name, "Ferro");
  assert.equal(entry.amount, 1);
});

test("createInstant rejects a blank medicine name", () => {
  const state = createInstant(
    emptyState(),
    {
      kind: "medicine",
      name: "   ",
      amount: 2,
      unit: "drops",
      at: today.toISOString(),
      note: "",
    },
    today,
  );
  assert.equal(state.entries.length, 0);
});

test("createInstant rejects a medicine amount of zero", () => {
  const state = createInstant(
    emptyState(),
    {
      kind: "medicine",
      name: "Vitamina D",
      amount: 0,
      unit: "drops",
      at: today.toISOString(),
      note: "",
    },
    today,
  );
  assert.equal(state.entries.length, 0);
});

test("createInstant rejects a negative medicine amount", () => {
  const state = createInstant(
    emptyState(),
    {
      kind: "medicine",
      name: "Vitamina D",
      amount: -1,
      unit: "drops",
      at: today.toISOString(),
      note: "",
    },
    today,
  );
  assert.equal(state.entries.length, 0);
});

test("createInstant rejects NaN medicine amount", () => {
  const state = createInstant(
    emptyState(),
    {
      kind: "medicine",
      name: "Vitamina D",
      amount: Number.NaN,
      unit: "drops",
      at: today.toISOString(),
      note: "",
    },
    today,
  );
  assert.equal(state.entries.length, 0);
});

test("createInstant rejects non-numeric medicine amount text", () => {
  const state = createInstant(
    emptyState(),
    {
      kind: "medicine",
      name: "Vitamina D",
      amount: Number("abc"),
      unit: "drops",
      at: today.toISOString(),
      note: "",
    },
    today,
  );
  assert.equal(state.entries.length, 0);
});

test("createInstant rejects a medicine amount above ten thousand", () => {
  const state = createInstant(
    emptyState(),
    {
      kind: "medicine",
      name: "Vitamina D",
      amount: 10_001,
      unit: "ml",
      at: today.toISOString(),
      note: "",
    },
    today,
  );
  assert.equal(state.entries.length, 0);
});

test("createInstant rejects a blank health title", () => {
  const state = createInstant(
    emptyState(),
    {
      kind: "health",
      title: "  ",
      at: today.toISOString(),
      note: "",
    },
    today,
  );
  assert.equal(state.entries.length, 0);
});

test("createInstant rejects a diaper entry with no choice", () => {
  const state = createInstant(
    emptyState(),
    {
      kind: "diaper",
      at: today.toISOString(),
      note: "",
    },
    today,
  );
  assert.equal(state.entries.length, 0);
});

test("saveBaby keeps the previous birth date when the new date is in the future", () => {
  const state = saveBaby(
    {
      ...emptyState(),
      baby: { name: "Isaac", birthDate: "2026-04-22" },
    },
    { name: "Isaac", birthDate: "2026-12-01" },
    today,
  );
  assert.equal(state.baby.birthDate, "2026-04-22");
});

test("saveBaby trims and cuts the name at eighty characters", () => {
  const longName = `  ${"n".repeat(90)}  `;
  const state = saveBaby(emptyState(), { name: longName, birthDate: null }, today);
  assert.equal(state.baby.name.length, 80);
  assert.equal(state.baby.name, "n".repeat(80));
});

test("createInstant trims and cuts a health title at eighty characters", () => {
  const longTitle = `  ${"t".repeat(90)}  `;
  const state = createInstant(
    emptyState(),
    {
      kind: "health",
      title: longTitle,
      at: today.toISOString(),
      note: "",
    },
    today,
  );
  const entry = state.entries[0] as { title: string };
  assert.equal(entry.title.length, 80);
  assert.equal(entry.title, "t".repeat(80));
});

test("setLocale stores English", () => {
  const state = setLocale(emptyState(), "en");
  assert.equal(state.locale, "en");
});

test("setLocale stores Portuguese", () => {
  const state = setLocale({ ...emptyState(), locale: "en" }, "pt");
  assert.equal(state.locale, "pt");
});

test("addEventType stores a trimmed name and icon", () => {
  const state = addEventType(emptyState(), { name: "  Banho  ", icon: "bath" });
  assert.equal(state.eventTypes.length, 1);
  assert.equal(state.eventTypes[0]?.name, "Banho");
  assert.equal(state.eventTypes[0]?.icon, "bath");
  assert.equal(state.eventTypes[0]?.timed, false);
});

test("addEventType can mark a type as needing a timer", () => {
  const state = addEventType(emptyState(), { name: "Passeio", icon: "baby", timed: true });
  assert.equal(state.eventTypes[0]?.timed, true);
});

test("addEventType stores a colour, leaves white out, and refuses an unknown one", () => {
  const blue = addEventType(emptyState(), { name: "Passeio", icon: "baby", color: "blue" });
  assert.equal(blue.eventTypes[0]?.color, "blue");
  const white = addEventType(emptyState(), { name: "Passeio", icon: "baby", color: "white" });
  assert.equal("color" in (white.eventTypes[0] ?? {}), false);
  const empty = emptyState();
  const refused = addEventType(empty, {
    name: "Passeio",
    icon: "baby",
    color: "#ff0000" as unknown as "blue",
  });
  assert.equal(refused, empty);
});

test("a custom entry carries an amount only on a type that takes one, and refuses a bad one", () => {
  const now = new Date("2026-09-28T12:00:00.000Z");
  const at = "2026-09-28T11:00:00.000Z";
  const withTypes = addEventType(
    addEventType(emptyState(), { name: "Biberão", icon: "bottle", amount: true }),
    { name: "Banho", icon: "bath" },
  );
  const [bottle, bath] = withTypes.eventTypes;
  assert.equal(bottle?.amount, true);
  assert.equal("amount" in (bath ?? {}), false);
  const logged = createCustomEntry(
    withTypes,
    { typeId: bottle!.id, at, amount: { value: 120, unit: "ml" }, note: "" },
    now,
  );
  const entry = logged.entries[0];
  assert.deepEqual(entry?.kind === "custom" ? entry.amount : null, { value: 120, unit: "ml" });
  // A type without Montante, a value the store cannot hold, an unknown unit: refused, not repaired.
  for (const [typeId, amount] of [
    [bath!.id, { value: 1, unit: "ml" }],
    [bottle!.id, { value: 0, unit: "ml" }],
    [bottle!.id, { value: 1.005, unit: "ml" }],
    [bottle!.id, { value: 5, unit: "lb" }],
  ] as const) {
    const refused = createCustomEntry(
      withTypes,
      { typeId, at, amount: amount as unknown as { value: number; unit: "ml" }, note: "" },
      now,
    );
    assert.equal(refused, withTypes, JSON.stringify(amount));
  }
  // An edit without an amount keeps it; null clears it.
  const id = entry!.id;
  const kept = updateCustomEntry(logged, id, { at, note: "morno" }, now);
  const keptEntry = kept.entries[0];
  assert.deepEqual(keptEntry?.kind === "custom" ? keptEntry.amount : null, { value: 120, unit: "ml" });
  const cleared = updateCustomEntry(logged, id, { at, amount: null, note: "" }, now);
  assert.equal("amount" in (cleared.entries[0] ?? {}), false);
});

test("a past timed custom entry is refused on an instant type, in the future or ending before it starts", () => {
  const now = new Date("2026-09-28T12:00:00.000Z");
  const state = addEventType(
    addEventType(emptyState(), { name: "Banho", icon: "bath", timed: true }),
    { name: "Fralda extra", icon: "star" },
  );
  const [timed, instant] = state.eventTypes;
  const ok = { typeId: timed!.id, startedAt: "2026-09-28T10:00:00.000Z", endedAt: "2026-09-28T10:30:00.000Z", note: "" };
  const saved = createCompletedCustomTimer(state, ok, now);
  const entry = saved.entries[0];
  assert.ok(entry?.kind === "custom" && entry.mode === "timer");
  assert.equal(entry.endedAt, ok.endedAt);
  assert.equal(createCompletedCustomTimer(state, { ...ok, typeId: instant!.id }, now), state);
  assert.equal(createCompletedCustomTimer(state, { ...ok, endedAt: "2026-09-28T13:00:00.000Z" }, now), state);
  assert.equal(createCompletedCustomTimer(state, { ...ok, endedAt: "2026-09-28T09:00:00.000Z" }, now), state);
  assert.equal(createCompletedCustomTimer(state, { ...ok, endedAt: ok.startedAt }, now), state, "no length");
  assert.equal(
    createCompletedCustomTimer(state, { ...ok, amount: { value: 5, unit: "ml" } }, now),
    state,
    "an amount on a type without Montante",
  );
});

test("addEventType rejects a blank name and a duplicate name", () => {
  const named = addEventType(emptyState(), { name: "Banho", icon: "bath" });
  assert.equal(addEventType(emptyState(), { name: "   ", icon: "bath" }).eventTypes.length, 0);
  assert.equal(addEventType(named, { name: "banho", icon: "star" }), named);
});

test("createCustomEntry logs an event for a saved type and rejects an unknown type", () => {
  const withType = addEventType(emptyState(), { name: "Banho", icon: "bath" });
  const typeId = withType.eventTypes[0]?.id;
  assert.ok(typeId);
  const logged = createCustomEntry(
    withType,
    { typeId, at: today.toISOString(), note: "  warm  " },
    today,
  );
  const entry = logged.entries[0];
  assert.equal(entry?.kind, "custom");
  if (entry?.kind !== "custom") return;
  assert.equal(entry.typeId, typeId);
  assert.equal(entry.note, "warm");
  assert.equal(
    createCustomEntry(emptyState(), { typeId: "missing", at: today.toISOString(), note: "" }, today)
      .entries.length,
    0,
  );
});

test("updateCustomEntry changes the note and removeEventType drops the type and its events", () => {
  const withType = addEventType(emptyState(), { name: "Banho", icon: "bath" });
  const typeId = withType.eventTypes[0]?.id;
  assert.ok(typeId);
  const logged = createCustomEntry(
    withType,
    { typeId, at: today.toISOString(), note: "" },
    today,
  );
  const id = logged.entries[0]?.id;
  assert.ok(id);
  const updated = updateCustomEntry(logged, id, { at: today.toISOString(), note: "done" }, today);
  const entry = updated.entries[0];
  assert.equal(entry?.kind, "custom");
  if (entry?.kind === "custom") assert.equal(entry.note, "done");
  const removed = removeEventType(updated, typeId);
  assert.equal(removed.eventTypes.length, 0);
  assert.equal(removed.entries.length, 0);
});

test("startCustomTimer opens one running entry and stopCustomTimer ends it", () => {
  const withType = addEventType(emptyState(), { name: "Passeio", icon: "baby", timed: true });
  const typeId = withType.eventTypes[0]?.id;
  assert.ok(typeId);
  const started = startCustomTimer(withType, typeId, today);
  assert.equal(startCustomTimer(started, typeId, today), started);
  const entry = started.entries[0];
  assert.equal(entry?.kind, "custom");
  if (entry?.kind !== "custom" || entry.mode !== "timer") return;
  assert.ok(entry.endedAt === null);
  const later = new Date(today.getTime() + 60_000);
  const stopped = stopCustomTimer(started, entry.id, later);
  const done = stopped.entries[0];
  if (done?.kind !== "custom" || done.mode !== "timer") {
    assert.fail("expected a timer entry");
  }
  assert.equal(done.endedAt, later.toISOString());
  assert.equal(
    createCustomEntry(withType, { typeId, at: today.toISOString(), note: "" }, today).entries.length,
    0,
  );
  const empty = emptyState();
  assert.equal(startCustomTimer(empty, typeId, today), empty);
});

test("openSleep and openBreast pick the latest start when a log holds several open entries", () => {
  const state = {
    ...emptyState(),
    entries: [
      { id: "s-old", kind: "sleep" as const, startedAt: new Date(2026, 8, 27, 20, 0).toISOString(), endedAt: null, note: "" },
      { id: "s-new", kind: "sleep" as const, startedAt: new Date(2026, 8, 28, 13, 0).toISOString(), endedAt: null, note: "" },
      { id: "b-old", kind: "breast" as const, startedAt: new Date(2026, 8, 28, 9, 0).toISOString(), endedAt: null, runs: [], note: "" },
      { id: "b-new", kind: "breast" as const, startedAt: new Date(2026, 8, 28, 12, 0).toISOString(), endedAt: null, runs: [], note: "" },
    ],
  };
  assert.equal(openSleep(state)?.id, "s-new");
  assert.equal(openBreast(state)?.id, "b-new");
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
  const late = saveTimed(state, "b1", { note: "n", startedAt: at(10, 15) }, now);
  const kept = late.entries[0] as BreastEntry;
  assert.equal(kept.startedAt, at(10, 0));
  assert.deepEqual(kept.runs, feed.runs);
  assert.equal(kept.note, "n");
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

test("updateInstant and updateCustomEntry keep an unchanged time that is ahead of the clock", () => {
  // The assistant inbox may store an instant a few minutes ahead, and another device's clock
  // may run ahead. Saving a note over it must not move it to now.
  const ahead = new Date(now.getTime() + 60 * 60_000).toISOString();
  const state = {
    ...emptyState(),
    eventTypes: [{ id: "t1", name: "Banho", icon: "star" as const, timed: false }],
    entries: [
      { id: "d", kind: "diaper" as const, at: ahead, condition: "wet" as const, note: "" },
      { id: "m", kind: "medicine" as const, at: ahead, name: "Vit", amount: 1, unit: "ml" as const, note: "" },
      { id: "h", kind: "health" as const, at: ahead, title: "Tosse", note: "" },
      { id: "c", kind: "custom" as const, mode: "instant" as const, typeId: "t1", at: ahead, note: "" },
    ],
  };
  let next = updateInstant(state, "d", { kind: "diaper", condition: "wet", at: ahead, note: "n" }, now);
  next = updateInstant(next, "m", { kind: "medicine", name: "Vit", amount: 1, unit: "ml", at: ahead, note: "n" }, now);
  next = updateInstant(next, "h", { kind: "health", title: "Tosse", at: ahead, note: "n" }, now);
  next = updateCustomEntry(next, "c", { at: ahead, note: "n" }, now);
  for (const entry of next.entries) {
    assert.equal("at" in entry && entry.at, ahead, entry.id);
    assert.equal(entry.note, "n", entry.id);
  }
  // A different time in the future is still set to now.
  const later = new Date(now.getTime() + 2 * 60 * 60_000).toISOString();
  const moved = updateInstant(state, "d", { kind: "diaper", condition: "wet", at: later, note: "" }, now);
  assert.equal((moved.entries[0] as { at: string }).at, now.toISOString());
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

test("a medicine amount with two decimals is stored exactly as given", () => {
  for (const amount of [0.29, 1.1, 0.07, 2.5, 10_000]) {
    const next = createInstant(
      emptyState(),
      { kind: "medicine", name: "Vit", amount, unit: "ml", at: "2026-03-01T09:00:00.000Z", note: "" },
      new Date("2026-03-01T10:00:00Z"),
    );
    const entry = next.entries[0];
    assert.ok(entry?.kind === "medicine");
    assert.equal(entry.amount, amount);
  }
});

test("a medicine amount with three decimals is refused, not rounded", () => {
  const state = emptyState();
  for (const amount of [1.005, 0.001, 2.499, 1e-9, 1.000000005]) {
    const next = createInstant(
      state,
      { kind: "medicine", name: "Vit", amount, unit: "ml", at: "2026-03-01T09:00:00.000Z", note: "" },
      new Date("2026-03-01T10:00:00Z"),
    );
    assert.equal(next, state);
  }
});

const MIN = 60_000;

function finishedFeed(): { state: ReturnType<typeof startSide>; id: string } {
  // 10:00 left 5 min, 10:07 right 3 min, ends 10:12 (a 2 min gap and a 2 min tail).
  const at = (h: number, m: number) => new Date(2026, 8, 28, h, m, 0).toISOString();
  const entry: BreastEntry = {
    id: "feed",
    kind: "breast",
    startedAt: at(10, 0),
    endedAt: at(10, 12),
    runs: [
      { side: "left", startedAt: at(10, 0), endedAt: at(10, 5) },
      { side: "right", startedAt: at(10, 7), endedAt: at(10, 10) },
    ],
    note: "",
  };
  return { state: { ...emptyState(), entries: [entry] }, id: entry.id };
}

test("rewriteBreast moves a feed whose sides keep their lengths as a whole", () => {
  const { state, id } = finishedFeed();
  const startedAt = new Date(2026, 8, 28, 3, 42, 0).toISOString();
  const next = rewriteBreast(
    state,
    id,
    { note: "", startedAt, leftMs: 5 * MIN, rightMs: 3 * MIN, pauseMs: 4 * MIN },
    now,
  );
  const entry = next.entries[0] as BreastEntry;
  assert.equal(entry.startedAt, startedAt);
  assert.deepEqual(sideTotals(entry, now), { left: 5 * MIN, right: 3 * MIN });
  assert.equal(entry.endedAt, new Date(2026, 8, 28, 3, 54, 0).toISOString());
  assert.equal(entry.runs.length, 2);
  assert.equal(entry.runs[1].startedAt, new Date(2026, 8, 28, 3, 49, 0).toISOString());
});

test("rewriteBreast lays the sides out again when one changes length", () => {
  const { state, id } = finishedFeed();
  const next = rewriteBreast(
    state,
    id,
    {
      note: " ok ",
      startedAt: new Date(2026, 8, 28, 10, 0, 0).toISOString(),
      leftMs: 10 * MIN,
      rightMs: 6 * MIN,
      pauseMs: 1 * MIN,
    },
    now,
  );
  const entry = next.entries[0] as BreastEntry;
  assert.deepEqual(sideTotals(entry, now), { left: 10 * MIN, right: 6 * MIN });
  assert.equal(pauseDurationMs(entry, now), 1 * MIN);
  assert.deepEqual(
    entry.runs.map((run) => run.side),
    ["left", "right"],
  );
  assert.equal(entry.endedAt, new Date(2026, 8, 28, 10, 17, 0).toISOString());
  assert.equal(entry.note, "ok");
});

test("rewriteBreast refuses times that end after now or feed no side", () => {
  const { state, id } = finishedFeed();
  const late = {
    note: "",
    startedAt: new Date(2026, 8, 28, 14, 20, 0).toISOString(),
    leftMs: 15 * MIN,
    rightMs: 0,
    pauseMs: 0,
  };
  assert.equal(breastTimesProblem(late, now), "form.breastEndFuture");
  assert.equal(rewriteBreast(state, id, late, now), state);
  const empty = { ...late, startedAt: new Date(2026, 8, 28, 9, 0, 0).toISOString(), leftMs: 0 };
  assert.equal(breastTimesProblem(empty, now), "form.breastEmpty");
  assert.equal(rewriteBreast(state, id, empty, now), state);
});

test("createCompletedBreast logs a past feed starting on the side it is given", () => {
  const startedAt = new Date(2026, 8, 28, 13, 0, 0).toISOString();
  const next = createCompletedBreast(
    emptyState(),
    { note: "", startedAt, leftMs: 4 * MIN, rightMs: 6 * MIN, pauseMs: 2 * MIN, first: "right" },
    now,
  );
  const entry = next.entries[0] as BreastEntry;
  assert.equal(entry.startedAt, startedAt);
  assert.deepEqual(
    entry.runs.map((run) => run.side),
    ["right", "left"],
  );
  assert.equal(entry.endedAt, new Date(2026, 8, 28, 13, 12, 0).toISOString());
  assert.ok(openBreast(next) === null);
});

test("createCompletedBreast changes nothing while a feed is going", () => {
  const state = startSide(emptyState(), "left", now);
  const next = createCompletedBreast(
    state,
    {
      note: "",
      startedAt: new Date(2026, 8, 28, 13, 0, 0).toISOString(),
      leftMs: 4 * MIN,
      rightMs: 0,
      pauseMs: 0,
      first: "left",
    },
    now,
  );
  assert.equal(next, state);
});

test("updateEventType changes every field and keeps the id", () => {
  const state = addEventType(emptyState(), { name: "Banho", icon: "bath" });
  const id = state.eventTypes[0]!.id;
  const next = updateEventType(state, id, {
    name: "  Passeio ",
    icon: "walk",
    color: "blue",
    amount: true,
    timed: true,
  });
  assert.deepEqual(next.eventTypes, [
    { id, name: "Passeio", icon: "walk", color: "blue", amount: true, timed: true },
  ]);
  const white = updateEventType(next, id, { name: "Passeio", icon: "walk", color: "white" });
  assert.deepEqual(white.eventTypes, [{ id, name: "Passeio", icon: "walk", timed: false }]);
});

test("updateEventType refuses a name another type has, keeps its own, and returns state unchanged when nothing changes", () => {
  const state = addEventType(addEventType(emptyState(), { name: "Banho", icon: "bath" }), {
    name: "Passeio",
    icon: "walk",
  });
  const [bath] = state.eventTypes;
  assert.equal(updateEventType(state, bath!.id, { name: "passeio", icon: "bath" }), state);
  assert.equal(updateEventType(state, bath!.id, { name: "Banho", icon: "bath" }), state);
  assert.equal(updateEventType(state, bath!.id, { name: " ", icon: "bath" }), state);
  assert.equal(updateEventType(state, "missing", { name: "X", icon: "bath" }), state);
  const renamed = updateEventType(state, bath!.id, { name: "banho", icon: "bath" });
  assert.equal(renamed.eventTypes[0]?.name, "banho");
});

test("updateEventType keeps each entry's shape when the timer flips, and drops amounts only with Montante", () => {
  const at = "2026-09-28T11:00:00.000Z";
  const typed = addEventType(emptyState(), { name: "Biberão", icon: "bottle", amount: true });
  const id = typed.eventTypes[0]!.id;
  const logged = createCustomEntry(
    typed,
    { typeId: id, at, amount: { value: 120, unit: "ml" }, note: "n" },
    now,
  );
  const input = { name: "Biberão", icon: "bottle" as const, amount: true, timed: true };
  assert.equal(eventTypeUpdateCost(logged, id, input), 0);
  const timed = updateEventType(logged, id, input);
  assert.equal(timed.eventTypes[0]?.timed, true);
  assert.equal(timed.entries, logged.entries);
  const back = updateEventType(timed, id, { ...input, timed: false });
  assert.deepEqual(back.entries, logged.entries);
  assert.equal(eventTypeUpdateCost(logged, id, { ...input, amount: false }), 1);
  const plain = updateEventType(logged, id, { ...input, timed: false, amount: false });
  const [instant] = plain.entries;
  assert.ok(instant?.kind === "custom" && instant.mode === "instant");
  assert.equal(instant.at, at);
  assert.equal(instant.note, "n");
  assert.equal("amount" in instant, false);
});

test("updateEventType will not turn the timer off while one of the type runs", () => {
  const typed = addEventType(emptyState(), { name: "Passeio", icon: "walk", timed: true });
  const id = typed.eventTypes[0]!.id;
  const running = startCustomTimer(typed, id, now);
  assert.notEqual(running, typed);
  assert.equal(updateEventType(running, id, { name: "Passeio", icon: "walk", timed: false }), running);
  const renamed = updateEventType(running, id, { name: "Volta", icon: "walk", timed: true });
  assert.equal(renamed.eventTypes[0]?.name, "Volta");
});

test("resumeCustomTimer refuses a timer whose type no longer runs one", () => {
  const typed = addEventType(emptyState(), { name: "Passeio", icon: "walk", timed: true });
  const id = typed.eventTypes[0]!.id;
  const started = startCustomTimer(typed, id, now);
  const entryId = started.entries[0]!.id;
  const done = stopCustomTimer(started, entryId, now);
  const untimed = updateEventType(done, id, { name: "Passeio", icon: "walk", timed: false });
  assert.equal(untimed.eventTypes[0]?.timed, false);
  assert.equal(resumeCustomTimer(untimed, entryId), untimed);
  assert.notEqual(resumeCustomTimer(done, entryId), done);
});

test("runningTimer finds the unstopped timer of a type and nothing once it stops", () => {
  const typed = addEventType(emptyState(), { name: "Passeio", icon: "walk", timed: true });
  const id = typed.eventTypes[0]!.id;
  assert.ok(runningTimer(typed, id) === null);
  const running = startCustomTimer(typed, id, now);
  assert.equal(runningTimer(running, id)?.id, running.entries[0]?.id);
  assert.ok(runningTimer(running, "other") === null);
  const done = stopCustomTimer(running, running.entries[0]!.id, now);
  assert.ok(runningTimer(done, id) === null);
  assert.equal(hasRunningTimer(running, id), true);
  assert.equal(hasRunningTimer(done, id), false);
});
