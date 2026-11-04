import assert from "node:assert/strict";
import { test } from "vitest";
import { instantDraft, instantFieldsProblem, planInstantSave, type InstantFields } from "./instant-draft.ts";

const fields: InstantFields = {
  name: "",
  amount: "",
  unit: "drops",
  title: "",
  condition: undefined,
  note: "",
};
const now = new Date(2026, 8, 28, 15, 0, 0).getTime();
const at = (hour: number) => new Date(2026, 8, 28, hour, 0, 0).toISOString();

test("a medicine needs a name or a note, then a dose", () => {
  assert.equal(instantFieldsProblem("medicine", fields), "form.medicineName");
  assert.equal(instantFieldsProblem("medicine", { ...fields, name: " Dipirona " }), "form.medicineAmount");
  assert.equal(
    instantFieldsProblem("medicine", { ...fields, name: "x", amount: "0" }),
    "form.medicineAmount",
  );
  assert.ok(instantFieldsProblem("medicine", { ...fields, note: "n", amount: "0,5" }) === null);
});

test("a diaper needs a condition", () => {
  assert.equal(instantFieldsProblem("diaper", fields), "form.diaper");
  assert.ok(instantFieldsProblem("diaper", { ...fields, condition: "wet" }) === null);
});

test("a health entry needs a title or a note", () => {
  assert.equal(instantFieldsProblem("health", { ...fields, title: "  " }), "form.healthTitle");
  assert.ok(instantFieldsProblem("health", { ...fields, note: "fever" }) === null);
  assert.ok(instantFieldsProblem("health", { ...fields, title: "Fever" }) === null);
});

test("a medicine with no name takes its note as the name and keeps no note", () => {
  const draft = instantDraft("medicine", { ...fields, amount: "2,5", note: "Dipirona", unit: "ml" }, at(9));
  assert.deepEqual(draft, {
    kind: "medicine",
    name: "Dipirona",
    amount: 2.5,
    unit: "ml",
    at: at(9),
    note: "",
  });
});

test("a medicine with a name keeps the note as typed", () => {
  const draft = instantDraft("medicine", { ...fields, name: " A ", amount: "1", note: " n " }, at(9));
  assert.deepEqual(draft, {
    kind: "medicine",
    name: "A",
    amount: 1,
    unit: "drops",
    at: at(9),
    note: " n ",
  });
});

test("a medicine with a dose that cannot be read has no draft", () => {
  assert.ok(instantDraft("medicine", { ...fields, name: "A", amount: "1.005" }, at(9)) === null);
});

test("a health entry with no title takes its note as the title", () => {
  assert.deepEqual(instantDraft("health", { ...fields, note: "Fever" }, at(9)), {
    kind: "health",
    title: "Fever",
    at: at(9),
    note: "",
  });
  assert.deepEqual(instantDraft("health", { ...fields, title: "Fever", note: "38.5" }, at(9)), {
    kind: "health",
    title: "Fever",
    at: at(9),
    note: "38.5",
  });
});

test("a diaper draft carries its condition and note", () => {
  assert.deepEqual(instantDraft("diaper", { ...fields, condition: "both", note: "x" }, at(9)), {
    kind: "diaper",
    condition: "both",
    at: at(9),
    note: "x",
  });
});

test("planInstantSave says a missing field before a future time", () => {
  const plan = planInstantSave({
    kind: "diaper",
    fields,
    atLocal: "2026-09-29T09:00",
    storedAt: undefined,
    now,
  });
  assert.deepEqual(plan, { problem: "form.diaper" });
});

test("planInstantSave refuses a future time and otherwise hands back the draft", () => {
  const input = {
    kind: "diaper" as const,
    fields: { ...fields, condition: "wet" as const },
    storedAt: undefined,
    now,
  };
  assert.deepEqual(planInstantSave({ ...input, atLocal: "2026-09-28T16:00" }), {
    problem: "form.timeFuture",
  });
  assert.deepEqual(planInstantSave({ ...input, atLocal: "2026-09-28T09:00" }), {
    draft: { kind: "diaper", condition: "wet", at: at(9), note: "" },
  });
});
