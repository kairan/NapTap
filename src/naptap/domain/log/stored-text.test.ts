import assert from "node:assert/strict";
import { test } from "vitest";
import { emptyState } from "@/naptap/storage/storage.ts";
import type { Change } from "../change.ts";
import type { LogEntry, LogState } from "../types.ts";
import { createCompletedBreast, rewriteBreast, saveFeed } from "./breast.ts";
import {
  createCompletedCustomTimer,
  createCustomEntry,
  saveCustomTimer,
  updateCustomEntry,
} from "./custom.ts";
import { createInstant, updateInstant } from "./instant.ts";
import { isStoredName, isStoredNote } from "./shared.ts";
import { createCompletedSleep, saveSleep } from "./sleep.ts";

// The forms trim (their draft parsers); the log refuses text it would have to trim or cut, and an
// amount it would have to round, and never repairs them. Each change that takes a note is here.
const now = new Date(2026, 8, 28, 15, 0, 0);
const at = (hour: number, minute = 0) => new Date(2026, 8, 28, hour, minute, 0).toISOString();
const MIN = 60_000;

const BAD_NOTES = [" colo", "colo ", "colo\n", "\tcolo", "x".repeat(3001)];

const state: LogState = {
  ...emptyState(),
  eventTypes: [
    { id: "bath", name: "Banho", icon: "bath", amount: true, timed: false },
    { id: "walk", name: "Passeio", icon: "walk", amount: true, timed: true },
  ],
  entries: [
    { id: "s", kind: "sleep", startedAt: at(10), endedAt: at(11), note: "" },
    {
      id: "b",
      kind: "breast",
      startedAt: at(12),
      endedAt: at(12, 10),
      runs: [{ side: "left", startedAt: at(12), endedAt: at(12, 10) }],
      note: "",
    },
    { id: "c", kind: "custom", mode: "instant", typeId: "bath", at: at(13), note: "" },
    { id: "t", kind: "custom", mode: "timer", typeId: "walk", startedAt: at(13), endedAt: at(13, 30), note: "" },
    { id: "d", kind: "diaper", at: at(14), condition: "wet", note: "" },
  ] satisfies LogEntry[],
};

/** Every change that stores a note, with that note. */
const withNote: Record<string, (note: string) => Change> = {
  createCompletedSleep: (note) => createCompletedSleep(state, at(8), at(9), now, note),
  saveSleep: (note) => saveSleep(state, "s", { note, startedAt: at(10), pauseMs: 0 }, now),
  saveFeed: (note) => saveFeed(state, "b", { note, startedAt: at(12), pauseMs: 0 }, now),
  rewriteBreast: (note) =>
    rewriteBreast(state, "b", { note, startedAt: at(12), leftMs: 5 * MIN, rightMs: 5 * MIN, pauseMs: 0 }, now),
  createCompletedBreast: (note) =>
    createCompletedBreast(state, { note, first: "right", startedAt: at(6), leftMs: 0, rightMs: 5 * MIN, pauseMs: 0 }, now),
  createCustomEntry: (note) => createCustomEntry(state, { typeId: "bath", at: at(14), note }, now),
  createCompletedCustomTimer: (note) =>
    createCompletedCustomTimer(state, { typeId: "walk", startedAt: at(6), endedAt: at(7), note }, now),
  saveCustomTimer: (note) => saveCustomTimer(state, "t", { note, startedAt: at(13) }, now),
  updateCustomEntry: (note) => updateCustomEntry(state, "c", { at: at(13), note }, now),
  createInstant: (note) => createInstant(state, { kind: "diaper", condition: "dirty", at: at(14), note }, now),
  updateInstant: (note) => updateInstant(state, "d", { kind: "diaper", condition: "wet", at: at(14), note }, now),
};

test("every change that takes a note stores a trimmed one as given", () => {
  for (const [name, change] of Object.entries(withNote)) {
    const result = change("colo, depois dormiu");
    assert.equal(result.kind, "changed", name);
    if (result.kind !== "changed") continue;
    assert.ok(
      result.state.entries.some((entry) => entry.note === "colo, depois dormiu"),
      `${name} stores the note as given`,
    );
  }
});

test("every change that takes a note refuses one it would have to trim or cut", () => {
  for (const [name, change] of Object.entries(withNote)) {
    for (const note of BAD_NOTES) {
      assert.deepEqual(change(note), { kind: "refused", problem: "log.invalid" }, `${name} ${JSON.stringify(note)}`);
    }
  }
});

test("a medicine name or health title is refused, not trimmed or cut", () => {
  const medicine = (name: string) => ({ kind: "medicine" as const, name, amount: 1, unit: "ml" as const, at: at(14), note: "" });
  for (const name of ["", " Vit D", "Vit D ", "n".repeat(81)]) {
    assert.deepEqual(createInstant(state, medicine(name), now), { kind: "refused", problem: "form.medicineName" });
  }
  assert.deepEqual(createInstant(state, { kind: "health", title: "Tosse\n", at: at(14), note: "" }, now), {
    kind: "refused",
    problem: "form.healthTitle",
  });
});

test("an amount the log would have to round is refused, on a medicine and on a custom entry", () => {
  const dose = { kind: "medicine" as const, name: "Vit D", unit: "ml" as const, at: at(14), note: "" };
  for (const amount of [1.005, 0.001, 0, -1, 10_000.01]) {
    assert.deepEqual(createInstant(state, { ...dose, amount }, now), { kind: "refused", problem: "form.medicineAmount" });
    const measure = { value: amount, unit: "ml" as const };
    assert.deepEqual(createCustomEntry(state, { typeId: "bath", at: at(14), amount: measure, note: "" }, now), {
      kind: "refused",
      problem: "form.amount",
    });
    assert.deepEqual(updateCustomEntry(state, "c", { at: at(13), amount: measure, note: "" }, now), {
      kind: "refused",
      problem: "form.amount",
    });
  }
  assert.equal(createInstant(state, { ...dose, amount: 0.29 }, now).kind, "changed");
});

test("the stored-text rules", () => {
  assert.ok(isStoredNote(""));
  assert.ok(isStoredNote("a\nb"));
  assert.ok(isStoredNote("x".repeat(3000)));
  for (const note of BAD_NOTES) assert.equal(isStoredNote(note), false, JSON.stringify(note));
  assert.equal(isStoredName(""), false);
  assert.ok(isStoredName("n".repeat(80)));
  assert.equal(isStoredName("n".repeat(81)), false);
});
