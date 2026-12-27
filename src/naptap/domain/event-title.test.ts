import assert from "node:assert/strict";
import { test } from "vitest";
import { goneTitle, removeEntryQuestion, sleepEntryTitle, taggedSleepTitle } from "./event-title.ts";
import type { BreastEntry, CustomEntry, EventType, MedicineEntry, SleepEntry } from "./types.ts";

function at(hour: number, minute = 0): string {
  return new Date(2026, 8, 28, hour, minute, 0).toISOString();
}

function from(startedAt: string, sleepKind?: SleepEntry["sleepKind"]) {
  return { startedAt, ...(sleepKind ? { sleepKind } : {}) };
}

test("an open sleep is asleep, and a finished one is a nap or a night", () => {
  assert.equal(sleepEntryTitle(true, from(at(11)), "pt"), "A dormir");
  assert.equal(sleepEntryTitle(true, from(at(22)), "en"), "Asleep");
  assert.equal(sleepEntryTitle(false, from(at(10)), "pt"), "Soneca");
  assert.equal(sleepEntryTitle(false, from(at(10)), "en"), "Nap");
  assert.equal(sleepEntryTitle(false, from(at(7)), "pt"), "Soneca");
  assert.equal(sleepEntryTitle(false, from(at(18, 59)), "en"), "Nap");
  assert.equal(sleepEntryTitle(false, from(at(6, 59)), "pt"), "Noite");
  assert.equal(sleepEntryTitle(false, from(at(19)), "en"), "Night");
});

test("the parent's choice of nap or night outranks the start hour", () => {
  assert.equal(sleepEntryTitle(false, from(at(20), "nap"), "pt"), "Soneca");
  assert.equal(sleepEntryTitle(false, from(at(13), "night"), "en"), "Night");
});

test("beside its tag a night is called Sono, so the row does not say Noite twice", () => {
  assert.equal(taggedSleepTitle({ kind: "night", running: false }, "pt"), "Sono");
  assert.equal(taggedSleepTitle({ kind: "night", running: false }, "en"), "Sleep");
  assert.equal(taggedSleepTitle({ kind: "nap", running: false }, "pt"), "Soneca");
  assert.equal(taggedSleepTitle({ kind: "night", running: true }, "pt"), "A dormir");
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

test("a name is shown as typed, whatever replacement patterns it holds", () => {
  const medicine: MedicineEntry = {
    id: "m",
    kind: "medicine",
    at: at(9, 5),
    name: "Dói$'$&$$ $1",
    amount: 2,
    unit: "ml",
    note: "",
  };
  assert.equal(
    removeEntryQuestion(medicine, "pt", []),
    "Remover a dose de Dói$'$&$$ $1 das 09:05?",
  );
  const health = { id: "h", kind: "health" as const, at: at(9, 5), title: "a$&b", note: "" };
  assert.match(removeEntryQuestion(health, "pt", []), /a\$&b/);
  const custom = {
    id: "c",
    kind: "custom" as const,
    mode: "instant" as const,
    typeId: "t",
    at: at(9, 5),
    note: "",
  };
  const types = [{ id: "t", name: "Banho$'", icon: "star" as const, timed: false }];
  assert.match(removeEntryQuestion(custom, "pt", types), /Banho\$'/);
});

test("a name that looks like a placeholder is shown as typed, in both locales", () => {
  const dose = (name: string): MedicineEntry => ({
    id: "m",
    kind: "medicine",
    at: at(9, 5),
    name,
    amount: 2,
    unit: "ml",
    note: "",
  });
  assert.equal(
    removeEntryQuestion(dose("vitamina {time}"), "pt", []),
    "Remover a dose de vitamina {time} das 09:05?",
  );
  assert.equal(
    removeEntryQuestion(dose("vitamina {time}"), "en", []),
    "Remove the 09:05 vitamina {time} dose?",
  );
  assert.equal(
    removeEntryQuestion(dose("{what}"), "pt", []),
    "Remover a dose de {what} das 09:05?",
  );
  assert.equal(
    removeEntryQuestion(dose("{what}"), "en", []),
    "Remove the 09:05 {what} dose?",
  );
  assert.equal(
    removeEntryQuestion(dose("{__proto__}{constructor}"), "en", []),
    "Remove the 09:05 {__proto__}{constructor} dose?",
  );
  const health = { id: "h", kind: "health" as const, at: at(9, 5), title: "{time}", note: "" };
  assert.equal(removeEntryQuestion(health, "pt", []), "Remover {time} das 09:05?");
  assert.equal(removeEntryQuestion(health, "en", []), "Remove the 09:05 {time}?");
});

test("goneTitle names the removed entry as its row did, and a custom one whose type went as Removido", () => {
  const sleep: SleepEntry = { id: "s", kind: "sleep", startedAt: at(10), endedAt: at(11), note: "" };
  const medicine: MedicineEntry = { id: "m", kind: "medicine", at: at(12), name: "Vitamina D", amount: 2, unit: "drops", note: "" };
  const bath: EventType = { id: "bath", name: "Banho", icon: "star", timed: false };
  const custom: CustomEntry = { id: "c", kind: "custom", mode: "instant", typeId: "bath", at: at(13), note: "" };
  assert.equal(goneTitle(sleep, "pt", []), "Sono");
  assert.equal(goneTitle(medicine, "pt", []), "Vitamina D");
  assert.equal(goneTitle(custom, "pt", [bath]), "Banho");
  assert.equal(goneTitle(custom, "pt", []), "Removido");
  assert.equal(goneTitle(custom, "en", []), "Removed");
});
