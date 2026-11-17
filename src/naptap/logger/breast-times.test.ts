import assert from "node:assert/strict";
import { test } from "vitest";
import { openBreast } from "@/naptap/domain/log/breast.ts";
import { emptyState } from "@/naptap/storage/storage.ts";
import type { BreastEntry } from "@/naptap/domain/types.ts";
import { createCompletedBreast, startSide } from "@/naptap/domain/log/test-support.ts";
import {
  breastEditView,
  newBreastStartedAt,
  planBreastEditSave,
  type BreastEdits,
} from "./breast-times.ts";

const MIN = 60_000;
const now = new Date(2026, 8, 28, 15, 0, 0);
const nowMs = now.getTime();
const at = (hour: number, minute = 0) => new Date(2026, 8, 28, hour, minute, 0).toISOString();

const untouched = (): BreastEdits => ({
  startedAtLocal: "2026-09-28T10:00",
  leftEdit: null,
  rightEdit: null,
  pauseEdit: null,
  endEditLocal: null,
});

function finished(): BreastEntry {
  const state = createCompletedBreast(
    emptyState(),
    { startedAt: at(10), leftMs: 10 * MIN, rightMs: 5 * MIN, pauseMs: 5 * MIN, note: "", first: "left" },
    now,
  );
  return state.entries[0] as BreastEntry;
}

function open(): BreastEntry {
  const entry = openBreast(startSide(emptyState(), "left", new Date(2026, 8, 28, 14, 0, 0)));
  assert.ok(entry);
  return entry;
}

test("a finished feed untouched shows its stored times and nothing changed", () => {
  const entry = finished();
  const view = breastEditView(entry, untouched(), nowMs);
  assert.equal(view.finished, true);
  assert.equal(view.running, false);
  assert.equal(view.leftMs, 10 * MIN);
  assert.equal(view.rightMs, 5 * MIN);
  assert.equal(view.pauseMs, 5 * MIN);
  assert.equal(view.timesChanged, false);
  assert.equal(view.endTooEarly, false);
  assert.equal(view.endLocal, "2026-09-28T10:20");
});

test("a longer side moves the end that the form shows", () => {
  const entry = finished();
  const view = breastEditView(entry, { ...untouched(), leftEdit: 15 * MIN }, nowMs);
  assert.equal(view.timesChanged, true);
  assert.equal(view.endLocal, "2026-09-28T10:25");
  assert.equal(view.pauseMs, 5 * MIN);
});

test("a typed end becomes the pause that fills the gap", () => {
  const entry = finished();
  const view = breastEditView(entry, { ...untouched(), endEditLocal: "2026-09-28T10:30" }, nowMs);
  assert.equal(view.typedPauseMs, 15 * MIN);
  assert.equal(view.pauseMs, 15 * MIN);
  assert.equal(view.endTooEarly, false);
  assert.equal(view.timesChanged, true);
});

test("an end before the sides fit is too early", () => {
  const entry = finished();
  const view = breastEditView(entry, { ...untouched(), endEditLocal: "2026-09-28T10:10" }, nowMs);
  assert.ok(view.pauseMs < 0);
  assert.equal(view.endTooEarly, true);
  assert.deepEqual(planBreastEditSave(entry, view, nowMs, now), { problem: "form.breastEndEarly" });
});

test("saving changed times of a finished feed rewrites it", () => {
  const entry = finished();
  const view = breastEditView(entry, { ...untouched(), rightEdit: 8 * MIN }, nowMs);
  assert.deepEqual(planBreastEditSave(entry, view, nowMs, now), { how: "rewrite" });
});

test("saving times that end after the real clock is refused", () => {
  const entry = finished();
  const view = breastEditView(entry, { ...untouched(), pauseEdit: 6 * 60 * MIN }, nowMs);
  assert.deepEqual(planBreastEditSave(entry, view, nowMs, now), { problem: "form.breastEndFuture" });
});

test("saving a finished feed with nothing changed is a plain save", () => {
  const entry = finished();
  const view = breastEditView(entry, untouched(), nowMs);
  assert.deepEqual(planBreastEditSave(entry, view, nowMs, now), { how: "timed" });
});

test("an open feed keeps its sides", () => {
  const entry = open();
  const edits: BreastEdits = { ...untouched(), startedAtLocal: "2026-09-28T14:00" };
  const view = breastEditView(entry, edits, nowMs);
  assert.equal(view.finished, false);
  assert.equal(view.running, true);
  assert.equal(view.side, "left");
  assert.equal(view.leftMs, 60 * MIN);
});

test("a paused feed keeps a pause typed past now, for Guardar to refuse", () => {
  // Fed 14:00 to 14:30, paused since; the clock is 15:00, so only 30 minutes fit.
  const paused: BreastEntry = {
    ...open(),
    runs: [{ side: "left", startedAt: at(14), endedAt: at(14, 30) }],
  };
  const view = breastEditView(paused, { ...untouched(), startedAtLocal: "2026-09-28T14:00", pauseEdit: 45 * MIN }, nowMs);
  assert.equal(view.pauseMs, 45 * MIN);
});

test("moving the start of an open feed ahead of now, or before it began a side, is refused", () => {
  const entry = open();
  const future = breastEditView(entry, { ...untouched(), startedAtLocal: "2026-09-28T16:00" }, nowMs);
  assert.deepEqual(planBreastEditSave(entry, future, nowMs, now), { problem: "form.timeFuture" });
  const earlier = breastEditView(entry, { ...untouched(), startedAtLocal: "2026-09-28T13:00" }, nowMs);
  assert.deepEqual(planBreastEditSave(entry, earlier, nowMs, now), { how: "timed" });
});

test("newBreastStartedAt follows the lengths until a start is typed", () => {
  assert.equal(newBreastStartedAt(null, 20 * MIN, nowMs), at(14, 40));
  assert.equal(newBreastStartedAt("2026-09-28T09:30", 20 * MIN, nowMs), at(9, 30));
  assert.ok(newBreastStartedAt("", 20 * MIN, nowMs) === null);
});
