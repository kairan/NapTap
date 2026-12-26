import assert from "node:assert/strict";
import { test } from "vitest";
import { activeSide, openBreast } from "./log/breast.ts";
import { openSleep } from "./log/sleep.ts";
import { stateAfter } from "./change.ts";
import { quickLog as runQuickLog, type QuickAction } from "./quick-log.ts";
import type { LogState } from "./types.ts";

// The log after the tap, and which form it opens.
function quickLog(state: LogState, action: QuickAction, now: Date) {
  const result = runQuickLog(state, action, now);
  return { state: stateAfter(state, result.change), change: result.change, openLogger: result.openLogger };
}
import { emptyState } from "@/naptap/storage/storage.ts";
import type { BreastEntry, DiaperEntry, EventType, MedicineEntry, SleepEntry } from "./types.ts";

const day = (h: number, m = 0) => new Date(2026, 9, 11, h, m, 0);

function diaperCount(state: ReturnType<typeof emptyState>) {
  return state.entries.filter((e) => e.kind === "diaper").length;
}

function medicineEntries(state: ReturnType<typeof emptyState>) {
  return state.entries.filter((e) => e.kind === "medicine") as MedicineEntry[];
}

test("diaper wet, dirty, and both add one entry each", () => {
  for (const condition of ["wet", "dirty", "both"] as const) {
    const now = day(10, 0);
    const state = emptyState();
    const before = diaperCount(state);
    const result = quickLog(state, { type: "diaper", condition }, now);
    assert.equal(diaperCount(result.state), before + 1);
    const added = result.state.entries.find(
      (e) => e.kind === "diaper" && e.condition === condition,
    ) as DiaperEntry;
    assert.ok(added);
    assert.equal(added.at, now.toISOString());
    assert.equal(added.note, "");
  }
});

test("medicine repeats latest dose at now", () => {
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
});

test("medicine with no history opens logger and does not add an entry", () => {
  const result = quickLog(emptyState(), { type: "medicine" }, day(12, 0));
  assert.equal(result.state.entries.length, 0);
  assert.equal(result.openLogger, "medicine");
});

test("health repeats the latest title at now, with an empty note", () => {
  const at12 = day(12, 0);
  const state = {
    ...emptyState(),
    entries: [
      { id: "h-old", kind: "health" as const, at: day(7, 0).toISOString(), title: "Tosse", note: "" },
      { id: "h-1", kind: "health" as const, at: day(8, 0).toISOString(), title: "Febre", note: "38,2" },
    ],
  };
  const result = quickLog(state, { type: "health" }, at12);
  const added = result.state.entries.filter((e) => e.kind === "health" && e.id !== "h-old" && e.id !== "h-1");
  assert.equal(added.length, 1);
  assert.deepEqual(
    added.map((e) => e.kind === "health" && [e.title, e.note, e.at]),
    [["Febre", "", at12.toISOString()]],
  );
  assert.ok(result.openLogger === null);
});

test("health with no history opens logger and does not add an entry", () => {
  const result = quickLog(emptyState(), { type: "health" }, day(12, 0));
  assert.equal(result.state.entries.length, 0);
  assert.equal(result.openLogger, "health");
});

test("a custom instant repeats the type at now with an empty note; with none it adds nothing", () => {
  const types = [{ id: "bottle", name: "Biberão", icon: "bottle" as const, timed: false }];
  const none = quickLog(
    { ...emptyState(), eventTypes: types },
    { type: "custom-instant", typeId: "bottle" },
    day(12, 0),
  );
  assert.equal(none.state.entries.length, 0);
  const state = {
    ...emptyState(),
    eventTypes: types,
    entries: [
      {
        id: "c-1",
        kind: "custom" as const,
        mode: "instant" as const,
        typeId: "bottle",
        at: day(8, 0).toISOString(),
        note: "120ml",
      },
    ],
  };
  const result = quickLog(state, { type: "custom-instant", typeId: "bottle" }, day(12, 0));
  const added = result.state.entries.filter((e) => e.id !== "c-1");
  assert.equal(added.length, 1);
  const entry = added[0];
  assert.ok(entry.kind === "custom" && entry.mode === "instant");
  assert.deepEqual([entry.typeId, entry.note, entry.at], ["bottle", "", day(12, 0).toISOString()]);
});

test("a custom instant repeats on a type whose only earlier entry is a kept timer", () => {
  const types = [{ id: "bath", name: "Banho", icon: "bath" as const, timed: false }];
  const state = {
    ...emptyState(),
    eventTypes: types,
    entries: [
      {
        id: "t-1",
        kind: "custom" as const,
        mode: "timer" as const,
        typeId: "bath",
        startedAt: day(8, 0).toISOString(),
        endedAt: day(8, 30).toISOString(),
        note: "",
      },
    ],
  };
  const result = quickLog(state, { type: "custom-instant", typeId: "bath" }, day(12, 0));
  assert.equal(result.state.entries.length, 2);
  const later = quickLog(state, { type: "custom-instant", typeId: "bath" }, day(7, 0));
  assert.equal(later.state.entries.length, 1);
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
  assert.equal(
    second.state.entries.filter((e) => e.kind === "sleep" && e.endedAt === null).length,
    1,
  );
});

test("stop-sleep sets endedAt", () => {
  const start = day(9, 0);
  const stop = day(10, 0);
  const started = quickLog(emptyState(), { type: "start-sleep" }, start);
  const stopped = quickLog(started.state, { type: "stop-sleep" }, stop);
  const sleep = stopped.state.entries[0] as SleepEntry;
  assert.equal(sleep.endedAt, stop.toISOString());
  assert.equal(stopped.state.entries.length, 1);
});

test("start-side left then right ends the left run and opens the right", () => {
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
});

test("end-feed closes the session", () => {
  const t0 = day(9, 0);
  const t1 = day(9, 30);
  const t2 = day(10, 0);
  let state = quickLog(emptyState(), { type: "start-side", side: "left" }, t0).state;
  state = quickLog(state, { type: "start-side", side: "right" }, t1).state;
  const ended = quickLog(state, { type: "end-feed" }, t2);
  const closed = ended.state.entries[0] as BreastEntry;
  assert.ok(closed.endedAt);
  assert.ok(openBreast(ended.state) === null);
});

test("start-custom and stop-custom run a timed type's timer, and skip untimed or unknown types", () => {
  const eventTypes: EventType[] = [
    { id: "bath", name: "Banho", icon: "bath", timed: true },
    { id: "bottle", name: "Biberão", icon: "bottle", timed: false },
  ];
  const base = { ...emptyState(), eventTypes };
  const started = quickLog(base, { type: "start-custom", typeId: "bath" }, day(10, 0)).state;
  assert.equal(started.entries.length, 1);
  const [entry] = started.entries;
  assert.ok(entry.kind === "custom" && entry.mode === "timer" && entry.endedAt === null);
  // A second start does not add another open timer.
  assert.equal(quickLog(started, { type: "start-custom", typeId: "bath" }, day(10, 1)).state.entries.length, 1);
  const stopped = quickLog(started, { type: "stop-custom", typeId: "bath" }, day(10, 5)).state;
  const [ended] = stopped.entries;
  assert.ok(ended.kind === "custom" && ended.mode === "timer" && ended.endedAt === day(10, 5).toISOString());
  assert.equal(quickLog(base, { type: "start-custom", typeId: "bottle" }, day(10, 0)).state.entries.length, 0);
  assert.equal(quickLog(base, { type: "stop-custom", typeId: "bath" }, day(10, 0)).state.entries.length, 0);
});

test("Dormir agora stores what the day says: a nap, or the night once the naps are done", () => {
  const sleep = (id: string, startedAt: Date, endedAt: Date): SleepEntry => ({
    id,
    kind: "sleep",
    startedAt: startedAt.toISOString(),
    endedAt: endedAt.toISOString(),
    note: "",
  });
  const state: LogState = {
    ...emptyState(),
    baby: { name: "Isaac", birthDate: "2026-02-01" },
    entries: [
      sleep("night", new Date(2026, 9, 10, 19, 30), day(6, 8)),
      sleep("nap-1", day(8, 43), day(9, 58)),
      sleep("nap-2", day(13, 13), day(14, 28)),
    ],
  };
  assert.equal(openSleep(quickLog(state, { type: "start-sleep" }, day(17, 43)).state)?.sleepKind, "night");
  assert.equal(openSleep(quickLog(state, { type: "start-sleep" }, day(15, 30)).state)?.sleepKind, "nap");
  assert.equal(openSleep(quickLog(state, { type: "start-sleep" }, day(20, 0)).state)?.sleepKind, "night");
});
