import assert from "node:assert/strict";
import { test } from "vitest";
import { parseInstantFields, planInstantSave, type InstantFields } from "./instant-draft.ts";

const medicine: Extract<InstantFields, { kind: "medicine" }> = { kind: "medicine", name: "", amount: "", unit: "drops", note: "" };
const health: Extract<InstantFields, { kind: "health" }> = { kind: "health", title: "", note: "" };
const diaper: Extract<InstantFields, { kind: "diaper" }> = { kind: "diaper", condition: undefined, note: "" };
const now = new Date(2026, 8, 28, 15, 0, 0).getTime();
const at = (hour: number) => new Date(2026, 8, 28, hour, 0, 0).toISOString();
const problemOf = (fields: InstantFields) => {
  const parsed = parseInstantFields(fields, at(9));
  return "problem" in parsed ? parsed.problem : null;
};

test("a medicine needs a name or a note, then a dose", () => {
  assert.equal(problemOf(medicine), "form.medicineName");
  assert.equal(problemOf({ ...medicine, name: " Dipirona " }), "form.medicineAmount");
  assert.equal(problemOf({ ...medicine, name: "x", amount: "0" }), "form.medicineAmount");
  assert.ok(problemOf({ ...medicine, note: "n", amount: "0,5" }) === null);
});

test("a diaper needs a condition", () => {
  assert.equal(problemOf(diaper), "form.diaper");
  assert.ok(problemOf({ ...diaper, condition: "wet" }) === null);
});

test("a health entry needs a title or a note", () => {
  assert.equal(problemOf({ ...health, title: "  " }), "form.healthTitle");
  assert.ok(problemOf({ ...health, note: "fever" }) === null);
  assert.ok(problemOf({ ...health, title: "Fever" }) === null);
});

test("a medicine with no name takes its note as the name and keeps no note", () => {
  assert.deepEqual(parseInstantFields({ ...medicine, amount: "2,5", note: "Dipirona", unit: "ml" }, at(9)), {
    draft: { kind: "medicine", name: "Dipirona", amount: 2.5, unit: "ml", at: at(9), note: "" },
  });
});

test("a medicine with a name keeps the note as typed", () => {
  assert.deepEqual(parseInstantFields({ ...medicine, name: " A ", amount: "1", note: " n " }, at(9)), {
    draft: { kind: "medicine", name: "A", amount: 1, unit: "drops", at: at(9), note: " n " },
  });
});

test("a medicine with a dose that cannot be read is refused, not rounded", () => {
  assert.equal(problemOf({ ...medicine, name: "A", amount: "1.005" }), "form.medicineAmount");
});

test("a health entry with no title takes its note as the title", () => {
  assert.deepEqual(parseInstantFields({ ...health, note: "Fever" }, at(9)), {
    draft: { kind: "health", title: "Fever", at: at(9), note: "" },
  });
  assert.deepEqual(parseInstantFields({ ...health, title: "Fever", note: "38.5" }, at(9)), {
    draft: { kind: "health", title: "Fever", at: at(9), note: "38.5" },
  });
});

test("a diaper draft carries its condition and note", () => {
  assert.deepEqual(parseInstantFields({ ...diaper, condition: "both", note: "x" }, at(9)), {
    draft: { kind: "diaper", condition: "both", at: at(9), note: "x" },
  });
});

test("planInstantSave says a missing field before a future time", () => {
  const plan = planInstantSave({ fields: diaper, atLocal: "2026-09-29T09:00", storedAt: undefined, now });
  assert.deepEqual(plan, { problem: "form.diaper" });
});

test("planInstantSave refuses a future time and otherwise hands back the draft", () => {
  const input = { fields: { ...diaper, condition: "wet" as const }, storedAt: undefined, now };
  assert.deepEqual(planInstantSave({ ...input, atLocal: "2026-09-28T16:00" }), { problem: "form.timeFuture" });
  assert.deepEqual(planInstantSave({ ...input, atLocal: "2026-09-28T09:00" }), {
    draft: { kind: "diaper", condition: "wet", at: at(9), note: "" },
  });
});
