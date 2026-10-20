import assert from "node:assert/strict";
import { test } from "vitest";
import { removeEntryQuestion, sleepEntryTitle } from "./event-title.ts";
import type { BreastEntry, MedicineEntry, SleepEntry } from "./types.ts";

function at(hour: number, minute = 0): string {
  return new Date(2026, 8, 28, hour, minute, 0).toISOString();
}

test("an open sleep is asleep, and a finished one is a nap or a night", () => {
  assert.equal(sleepEntryTitle(true, at(11), "pt"), "A dormir");
  assert.equal(sleepEntryTitle(true, at(22), "en"), "Asleep");
  assert.equal(sleepEntryTitle(false, at(10), "pt"), "Soneca");
  assert.equal(sleepEntryTitle(false, at(10), "en"), "Nap");
  assert.equal(sleepEntryTitle(false, at(7), "pt"), "Soneca");
  assert.equal(sleepEntryTitle(false, at(18, 59), "en"), "Nap");
  assert.equal(sleepEntryTitle(false, at(6, 59), "pt"), "Noite");
  assert.equal(sleepEntryTitle(false, at(19), "en"), "Night");
});

test("the delete question names the entry and its time in both locales", () => {
  const feed: BreastEntry = {
    id: "b",
    kind: "breast",
    startedAt: at(16, 3),
    endedAt: at(16, 20),
    runs: [],
    note: "",
  };
  assert.equal(removeEntryQuestion(feed, "pt", []), "Remover a amamentação das 16:03?");
  assert.equal(removeEntryQuestion(feed, "en", []), "Remove the 16:03 feed?");

  const sleep: SleepEntry = {
    id: "s",
    kind: "sleep",
    startedAt: at(20, 15),
    endedAt: at(22),
    note: "",
  };
  assert.equal(removeEntryQuestion(sleep, "pt", []), "Remover o sono das 20:15?");
  assert.equal(removeEntryQuestion(sleep, "en", []), "Remove the 20:15 sleep?");

  const dose: MedicineEntry = {
    id: "m",
    kind: "medicine",
    at: at(8, 5),
    name: "Vitamina D",
    amount: 2,
    unit: "drops",
    note: "",
  };
  assert.equal(removeEntryQuestion(dose, "pt", []), "Remover a dose de Vitamina D das 08:05?");
  assert.equal(removeEntryQuestion(dose, "en", []), "Remove the 08:05 Vitamina D dose?");
});
