import assert from "node:assert/strict";
import { test } from "vitest";
import { activeSide, openBreast, openSleep } from "./log.ts";
import { applyQuickUndo, quickLog } from "./quick-log.ts";
import { emptyState } from "./storage.ts";
import type { BreastEntry, DiaperEntry, MedicineEntry, SleepEntry } from "./types.ts";

const day = (h: number, m = 0) => new Date(2026, 9, 11, h, m, 0);

function diaperCount(state: ReturnType<typeof emptyState>) {
  return state.entries.filter((e) => e.kind === "diaper").length;
}

function medicineEntries(state: ReturnType<typeof emptyState>) {
  return state.entries.filter((e) => e.kind === "medicine") as MedicineEntry[];
}

test("diaper wet, dirty, and both add one entry each; undo delete restores count", () => {
  for (const condition of ["wet", "dirty", "both"] as const) {
    const now = day(10, 0);
    let state = emptyState();
    const before = diaperCount(state);
    const result = quickLog(state, { type: "diaper", condition }, now);
    assert.equal(diaperCount(result.state), before + 1);
    const added = result.state.entries.find(
      (e) => e.kind === "diaper" && e.condition === condition,
    ) as DiaperEntry;
    assert.ok(added);
    assert.equal(added.at, now.toISOString());
    assert.equal(added.note, "");
    assert.ok(result.undo?.kind === "delete");
    state = applyQuickUndo(result.state, result.undo!);
    assert.equal(diaperCount(state), before);
  }
});

test("medicine repeats latest dose at now; undo leaves original only", () => {
  const at08 = day(8, 0);
  const at12 = day(12, 0);
  let state = emptyState();
  state = {
    ...state,
    entries: [
      {
        id: "med-1",
        kind: "medicine",
        at: at08.toISOString(),
        name: "Vit",
        amount: 5,
        unit: "drops",
        note: "with food",
      },
    ],
  };
  const result = quickLog(state, { type: "medicine" }, at12);
  assert.equal(medicineEntries(result.state).length, 2);
  const newMed = medicineEntries(result.state).find((e) => e.id !== "med-1");
  assert.ok(newMed);
  assert.equal(newMed.name, "Vit");
  assert.equal(newMed.amount, 5);
  assert.equal(newMed.unit, "drops");
  assert.equal(newMed.note, "");
  assert.equal(newMed.at, at12.toISOString());
  assert.ok(result.openLogger === null);
  assert.ok(result.undo?.kind === "delete");
  state = applyQuickUndo(result.state, result.undo!);
  assert.equal(medicineEntries(state).length, 1);
  assert.equal(medicineEntries(state)[0].id, "med-1");
});

test("medicine with no history opens logger and does not add an entry", () => {
  const result = quickLog(emptyState(), { type: "medicine" }, day(12, 0));
  assert.equal(result.state.entries.length, 0);
  assert.ok(result.undo === null);
  assert.equal(result.openLogger, "medicine");
});

test("start-sleep adds one open sleep; second start-sleep does not add another", () => {
  const now = day(9, 0);
  const first = quickLog(emptyState(), { type: "start-sleep" }, now);
  assert.ok(openSleep(first.state)?.endedAt === null);
  assert.equal(
    first.state.entries.filter((e) => e.kind === "sleep" && e.endedAt === null).length,
    1,
  );
  const second = quickLog(first.state, { type: "start-sleep" }, now);
  assert.equal(second.state, first.state);
  assert.ok(second.undo === null);
  assert.equal(
    second.state.entries.filter((e) => e.kind === "sleep" && e.endedAt === null).length,
    1,
  );
});

test("stop-sleep sets endedAt; undo replace clears endedAt", () => {
  const start = day(9, 0);
  const stop = day(10, 0);
  const started = quickLog(emptyState(), { type: "start-sleep" }, start);
  const stopped = quickLog(started.state, { type: "stop-sleep" }, stop);
  const sleep = stopped.state.entries[0] as SleepEntry;
  assert.equal(sleep.endedAt, stop.toISOString());
  assert.ok(stopped.undo?.kind === "replace");
  const restored = applyQuickUndo(stopped.state, stopped.undo!);
  const again = restored.entries[0] as SleepEntry;
  assert.ok(again.endedAt === null);
  assert.equal(restored.entries.length, 1);
});

test("start-side left then right; undo right restores open left run", () => {
  const t0 = day(9, 0);
  const t1 = day(9, 15);
  const left = quickLog(emptyState(), { type: "start-side", side: "left" }, t0);
  assert.equal(left.state.entries.filter((e) => e.kind === "breast").length, 1);
  const breast0 = openBreast(left.state)!;
  assert.equal(activeSide(breast0), "left");

  const right = quickLog(left.state, { type: "start-side", side: "right" }, t1);
  assert.equal(right.state.entries.filter((e) => e.kind === "breast").length, 1);
  const breast1 = openBreast(right.state)! as BreastEntry;
  assert.equal(activeSide(breast1), "right");
  assert.equal(breast1.runs.length, 2);
  assert.equal(breast1.runs[0].side, "left");
  assert.ok(breast1.runs[0].endedAt);
  assert.equal(breast1.runs[1].side, "right");
  assert.ok(breast1.runs[1].endedAt === null);

  assert.ok(right.undo?.kind === "replace");
  const restored = applyQuickUndo(right.state, right.undo!);
  const breastBack = openBreast(restored)! as BreastEntry;
  assert.equal(activeSide(breastBack), "left");
  assert.equal(breastBack.runs.length, 1);
  assert.ok(breastBack.runs[0].endedAt === null);
});

test("end-feed closes session; undo replace reopens it", () => {
  const t0 = day(9, 0);
  const t1 = day(9, 30);
  const t2 = day(10, 0);
  let state = quickLog(emptyState(), { type: "start-side", side: "left" }, t0).state;
  state = quickLog(state, { type: "start-side", side: "right" }, t1).state;
  const ended = quickLog(state, { type: "end-feed" }, t2);
  const closed = ended.state.entries[0] as BreastEntry;
  assert.ok(closed.endedAt);
  assert.ok(openBreast(ended.state) === null);
  assert.ok(ended.undo?.kind === "replace");
  const restored = applyQuickUndo(ended.state, ended.undo!);
  assert.ok(openBreast(restored));
  assert.ok((restored.entries[0] as BreastEntry).endedAt === null);
});
