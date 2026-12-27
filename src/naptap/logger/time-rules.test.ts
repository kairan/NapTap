import assert from "node:assert/strict";
import { toDatetimeLocal } from "@/naptap/domain/time.ts";
import { test } from "vitest";
import { elapsedMs, hourBefore, instantTime, intervalProblem, pastEnd, typedSpan } from "./time-rules.ts";

const now = new Date(2026, 8, 28, 15, 0, 0);
const nowMs = now.getTime();
const at = (hour: number, minute = 0) => new Date(2026, 8, 28, hour, minute, 0).toISOString();

test("intervalProblem refuses a changed start or end in the future", () => {
  const entry = { startedAt: at(10), endedAt: at(11) };
  assert.equal(intervalProblem(entry, at(16), at(17), nowMs), "form.timeFuture");
  assert.equal(intervalProblem(entry, at(10), at(16), nowMs), "form.timeFuture");
  assert.ok(intervalProblem(entry, at(9), at(12), nowMs) === null);
});

test("intervalProblem never refuses a time left as stored, even ahead of the clock", () => {
  const entry = { startedAt: at(16), endedAt: at(17) };
  assert.ok(intervalProblem(entry, at(16), at(17), nowMs) === null);
});

test("intervalProblem refuses an end before the start, and ignores the end of an open timer", () => {
  const entry = { startedAt: at(10), endedAt: at(11) };
  assert.equal(intervalProblem(entry, at(12), at(11), nowMs), "form.endBeforeStart");
  assert.ok(intervalProblem({ startedAt: at(10), endedAt: null }, at(9), undefined, nowMs) === null);
});

test("elapsedMs runs to now while open and to the typed or stored end once closed", () => {
  assert.equal(elapsedMs({ endedAt: null }, at(14), undefined, nowMs), 60 * 60_000);
  assert.equal(elapsedMs({ endedAt: at(12) }, at(10), at(13), nowMs), 3 * 60 * 60_000);
  assert.equal(elapsedMs({ endedAt: at(12) }, at(10), undefined, nowMs), 2 * 60 * 60_000);
  assert.equal(elapsedMs({ endedAt: at(12) }, at(13), undefined, nowMs), 0);
});

test("instantTime keeps the stored instant for a stamp left alone, even ahead of the clock", () => {
  const stored = new Date(2026, 8, 28, 15, 30, 20).toISOString();
  const local = toDatetimeLocal(new Date(stored));
  assert.deepEqual(instantTime(stored, local, nowMs), { at: stored });
});

test("instantTime reads a changed stamp and refuses one in the future", () => {
  const stored = at(10);
  assert.deepEqual(instantTime(stored, "2026-09-28T11:15", nowMs), { at: at(11, 15) });
  assert.deepEqual(instantTime(stored, "2026-09-28T15:01", nowMs), { problem: "form.timeFuture" });
});

test("instantTime of a new entry uses the stamp, or now when it cannot be read", () => {
  assert.deepEqual(instantTime(undefined, "2026-09-28T09:00", nowMs), { at: at(9) });
  assert.deepEqual(instantTime(undefined, "", nowMs), { at: now.toISOString() });
  assert.deepEqual(instantTime(undefined, "2026-09-29T09:00", nowMs), { problem: "form.timeFuture" });
});

test("pastEnd is now, or the start of the timer running, never ahead of the clock", () => {
  assert.equal(pastEnd(nowMs, null), nowMs);
  assert.equal(pastEnd(nowMs, { startedAt: at(14, 20) }), Date.parse(at(14, 20)));
  assert.equal(pastEnd(nowMs, { startedAt: at(15, 3) }), nowMs);
});

test("hourBefore opens on the hour before now, as instants", () => {
  const initial = hourBefore(nowMs);
  assert.equal(initial.startIso, at(14));
  assert.equal(initial.endIso, at(15));
  assert.equal(initial.start, "2026-09-28T14:00");
  assert.equal(initial.end, "2026-09-28T15:00");
});

test("typedSpan saves the defaults as the instants they stood for", () => {
  const initial = hourBefore(nowMs + 30_000);
  const clock = new Date(nowMs + 60_000);
  const span = typedSpan({ start: initial.start, end: initial.end }, initial, clock, true);
  assert.deepEqual(span, { startedAt: initial.startIso, endedAt: initial.endIso });
});

test("typedSpan refuses an unreadable or future stamp", () => {
  const initial = hourBefore(nowMs);
  assert.deepEqual(typedSpan({ start: "", end: initial.end }, initial, now, true), {
    problem: "form.timeFuture",
  });
  assert.deepEqual(typedSpan({ start: initial.start, end: "2026-09-28T15:30" }, initial, now, true), {
    problem: "form.timeFuture",
  });
});

test("typedSpan lets a sleep be a point but refuses an empty span for a custom timer", () => {
  const initial = hourBefore(nowMs);
  const point = { start: "2026-09-28T13:00", end: "2026-09-28T13:00" };
  assert.deepEqual(typedSpan(point, initial, now, true), { startedAt: at(13), endedAt: at(13) });
  assert.deepEqual(typedSpan(point, initial, now, false), { problem: "form.endBeforeStart" });
  const backwards = { start: "2026-09-28T13:00", end: "2026-09-28T12:00" };
  assert.deepEqual(typedSpan(backwards, initial, now, true), { problem: "form.endBeforeStart" });
});
