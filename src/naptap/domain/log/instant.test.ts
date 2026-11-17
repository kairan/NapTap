import assert from "node:assert/strict";
import { test } from "vitest";
import { emptyState } from "@/naptap/storage/storage.ts";
import type { MedicineEntry } from "../types.ts";
import * as instantChanges from "./instant.ts";
import { createInstant, updateCustomEntry, updateInstant } from "./test-support.ts";

const now = new Date(2026, 8, 28, 14, 30, 0);

const today = new Date(2026, 8, 28, 12, 0);

test("createInstant saves Vitamina D at two drops and 13:53", () => {
  const at = new Date(2026, 8, 28, 13, 53, 0);
  const savedAt = new Date(2026, 8, 28, 14, 0, 0);
  const state = createInstant(
    emptyState(),
    {
      kind: "medicine",
      name: "Vitamina D",
      amount: 2,
      unit: "drops",
      at: at.toISOString(),
      note: "",
    },
    savedAt,
  );
  assert.equal(state.entries.length, 1);
  const entry = state.entries[0] as MedicineEntry;
  assert.equal(entry.kind, "medicine");
  assert.equal(entry.name, "Vitamina D");
  assert.equal(entry.amount, 2);
  assert.equal(entry.unit, "drops");
  assert.equal(entry.at, at.toISOString());
});

test("updateInstant keeps the same medicine id", () => {
  const at = new Date(2026, 8, 28, 13, 53, 0);
  const created = createInstant(
    emptyState(),
    {
      kind: "medicine",
      name: "Vitamina D",
      amount: 2,
      unit: "drops",
      at: at.toISOString(),
      note: "",
    },
    at,
  );
  const id = created.entries[0].id;
  const next = updateInstant(
    created,
    id,
    {
      kind: "medicine",
      name: "Ferro",
      amount: 1,
      unit: "ml",
      at: at.toISOString(),
      note: "",
    },
    at,
  );
  const entry = next.entries[0] as MedicineEntry;
  assert.equal(entry.id, id);
  assert.equal(entry.name, "Ferro");
  assert.equal(entry.amount, 1);
});

test("createInstant rejects a blank medicine name", () => {
  const state = createInstant(
    emptyState(),
    {
      kind: "medicine",
      name: "   ",
      amount: 2,
      unit: "drops",
      at: today.toISOString(),
      note: "",
    },
    today,
  );
  assert.equal(state.entries.length, 0);
});

test("createInstant rejects a medicine amount of zero", () => {
  const state = createInstant(
    emptyState(),
    {
      kind: "medicine",
      name: "Vitamina D",
      amount: 0,
      unit: "drops",
      at: today.toISOString(),
      note: "",
    },
    today,
  );
  assert.equal(state.entries.length, 0);
});

test("createInstant rejects a negative medicine amount", () => {
  const state = createInstant(
    emptyState(),
    {
      kind: "medicine",
      name: "Vitamina D",
      amount: -1,
      unit: "drops",
      at: today.toISOString(),
      note: "",
    },
    today,
  );
  assert.equal(state.entries.length, 0);
});

test("createInstant rejects NaN medicine amount", () => {
  const state = createInstant(
    emptyState(),
    {
      kind: "medicine",
      name: "Vitamina D",
      amount: Number.NaN,
      unit: "drops",
      at: today.toISOString(),
      note: "",
    },
    today,
  );
  assert.equal(state.entries.length, 0);
});

test("createInstant rejects non-numeric medicine amount text", () => {
  const state = createInstant(
    emptyState(),
    {
      kind: "medicine",
      name: "Vitamina D",
      amount: Number("abc"),
      unit: "drops",
      at: today.toISOString(),
      note: "",
    },
    today,
  );
  assert.equal(state.entries.length, 0);
});

test("createInstant rejects a medicine amount above ten thousand", () => {
  const state = createInstant(
    emptyState(),
    {
      kind: "medicine",
      name: "Vitamina D",
      amount: 10_001,
      unit: "ml",
      at: today.toISOString(),
      note: "",
    },
    today,
  );
  assert.equal(state.entries.length, 0);
});

test("createInstant rejects a blank health title", () => {
  const state = createInstant(
    emptyState(),
    {
      kind: "health",
      title: "  ",
      at: today.toISOString(),
      note: "",
    },
    today,
  );
  assert.equal(state.entries.length, 0);
});

test("createInstant refuses a health title it would have to trim or cut, and stores one of eighty", () => {
  const draft = (title: string) => ({ kind: "health" as const, title, at: today.toISOString(), note: "" });
  for (const title of [" Tosse", "Tosse ", "t".repeat(81)]) {
    assert.deepEqual(instantChanges.createInstant(emptyState(), draft(title), today), {
      kind: "refused",
      problem: "form.healthTitle",
    });
  }
  const entry = createInstant(emptyState(), draft("t".repeat(80)), today).entries[0] as { title: string };
  assert.equal(entry.title, "t".repeat(80));
});

test("updateInstant and updateCustomEntry keep an unchanged time that is ahead of the clock", () => {
  // The assistant inbox may store an instant a few minutes ahead, and another device's clock
  // may run ahead. Saving a note over it must not move it to now.
  const ahead = new Date(now.getTime() + 60 * 60_000).toISOString();
  const state = {
    ...emptyState(),
    eventTypes: [{ id: "t1", name: "Banho", icon: "star" as const, timed: false }],
    entries: [
      { id: "d", kind: "diaper" as const, at: ahead, condition: "wet" as const, note: "" },
      { id: "m", kind: "medicine" as const, at: ahead, name: "Vit", amount: 1, unit: "ml" as const, note: "" },
      { id: "h", kind: "health" as const, at: ahead, title: "Tosse", note: "" },
      { id: "c", kind: "custom" as const, mode: "instant" as const, typeId: "t1", at: ahead, note: "" },
    ],
  };
  let next = updateInstant(state, "d", { kind: "diaper", condition: "wet", at: ahead, note: "n" }, now);
  next = updateInstant(next, "m", { kind: "medicine", name: "Vit", amount: 1, unit: "ml", at: ahead, note: "n" }, now);
  next = updateInstant(next, "h", { kind: "health", title: "Tosse", at: ahead, note: "n" }, now);
  next = updateCustomEntry(next, "c", { at: ahead, note: "n" }, now);
  for (const entry of next.entries) {
    assert.equal("at" in entry && entry.at, ahead, entry.id);
    assert.equal(entry.note, "n", entry.id);
  }
  // A different time in the future is refused, not moved to now: nothing is saved.
  const later = new Date(now.getTime() + 2 * 60 * 60_000).toISOString();
  const draft = { kind: "diaper" as const, condition: "wet" as const, at: later, note: "n" };
  assert.deepEqual(instantChanges.updateInstant(state, "d", draft, now), { kind: "refused", problem: "form.timeFuture" });
  assert.deepEqual(
    instantChanges.createInstant(state, draft, now),
    { kind: "refused", problem: "form.timeFuture" },
  );
});

test("a medicine amount with two decimals is stored exactly as given", () => {
  for (const amount of [0.29, 1.1, 0.07, 2.5, 10_000]) {
    const next = createInstant(
      emptyState(),
      { kind: "medicine", name: "Vit", amount, unit: "ml", at: "2026-03-01T09:00:00.000Z", note: "" },
      new Date("2026-03-01T10:00:00Z"),
    );
    const entry = next.entries[0];
    assert.ok(entry?.kind === "medicine");
    assert.equal(entry.amount, amount);
  }
});

test("a medicine amount with three decimals is refused, not rounded", () => {
  const state = emptyState();
  for (const amount of [1.005, 0.001, 2.499, 1e-9, 1.000000005]) {
    const next = createInstant(
      state,
      { kind: "medicine", name: "Vit", amount, unit: "ml", at: "2026-03-01T09:00:00.000Z", note: "" },
      new Date("2026-03-01T10:00:00Z"),
    );
    assert.equal(next, state);
  }
});
