import assert from "node:assert/strict";
import { test } from "vitest";
import { createCustomEntry } from "@/naptap/domain/log/custom.ts";
import { addEventType } from "@/naptap/domain/log/event-types.ts";
import { emptyState } from "@/naptap/storage/storage.ts";
import { lastMeasureUnit, measureToSave } from "./measure-field.ts";

const now = new Date(2026, 8, 28, 15, 0, 0);

test("lastMeasureUnit is ml until the type has been logged with an amount", () => {
  assert.equal(lastMeasureUnit([], "t1"), "ml");
});

test("lastMeasureUnit takes the unit of the latest entry of that type that has an amount", () => {
  let state = addEventType(emptyState(), { name: "Milk", icon: "bottle", amount: true });
  const typeId = state.eventTypes[0]!.id;
  state = createCustomEntry(
    state,
    { typeId, at: new Date(2026, 8, 28, 9).toISOString(), amount: { value: 3, unit: "oz" }, note: "" },
    now,
  );
  state = createCustomEntry(
    state,
    { typeId, at: new Date(2026, 8, 28, 10).toISOString(), note: "" },
    now,
  );
  assert.equal(lastMeasureUnit(state.entries, typeId), "oz");
  assert.equal(lastMeasureUnit(state.entries, "other"), "ml");
});

test("measureToSave keeps what is stored while the field is untouched or the type takes none", () => {
  assert.equal(measureToSave({ takesAmount: true, dirty: false, text: "5", unit: "ml" }), undefined);
  assert.equal(measureToSave({ takesAmount: false, dirty: true, text: "5", unit: "ml" }), undefined);
});

test("measureToSave clears an emptied field and reads a changed one", () => {
  assert.ok(measureToSave({ takesAmount: true, dirty: true, text: "  ", unit: "ml" }) === null);
  assert.deepEqual(measureToSave({ takesAmount: true, dirty: true, text: "2,5", unit: "oz" }), {
    value: 2.5,
    unit: "oz",
  });
});

test("measureToSave refuses an amount the store cannot hold", () => {
  assert.equal(measureToSave({ takesAmount: true, dirty: true, text: "1.005", unit: "ml" }), "refused");
  assert.equal(measureToSave({ takesAmount: true, dirty: true, text: "abc", unit: "ml" }), "refused");
});
