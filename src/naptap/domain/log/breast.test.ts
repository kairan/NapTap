import assert from "node:assert/strict";
import { test } from "vitest";
import { emptyState } from "@/naptap/storage/storage.ts";
import { activeSide, breastTimesProblem, openBreast, pauseDurationMs, sideTotals } from "./breast.ts";
import type { BreastEntry } from "../types.ts";
import { continueSide, createCompletedBreast, pauseBreast, rewriteBreast, startNewFeed, startSide, stopBreast } from "./test-support.ts";

const now = new Date(2026, 8, 28, 14, 30, 0);

function breastEntry(state: ReturnType<typeof startSide>): BreastEntry {
  const entry = openBreast(state);
  assert.ok(entry);
  return entry;
}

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
      note: "ok",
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

test("startNewFeed starts a feed, and never switches the side of one already going", () => {
  const fresh = startNewFeed(emptyState(), "right", now);
  assert.deepEqual(openBreast(fresh)?.runs.map((run) => run.side), ["right"]);
  assert.equal(startNewFeed(fresh, "left", now), fresh);
});

test("createCompletedBreast stores a finished feed beside one still going", () => {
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
  assert.equal(next.entries.length, 2);
  assert.equal(next.entries[0], state.entries[0]);
  assert.equal(openBreast(next)?.id, state.entries[0].id);
});
