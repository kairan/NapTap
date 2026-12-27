import assert from "node:assert/strict";
import { test } from "vitest";
import { emptyState } from "@/naptap/storage/storage.ts";
import { referenceAge } from "../routine.ts";
import { routineEditsChange } from "./routine.ts";
import { applyRoutineEdits, saveRoutineAge } from "./test-support.ts";

test("saving keeps only the figures that differ from the reference", () => {
  const reference = referenceAge(4).values;
  const state = saveRoutineAge(emptyState(), 4, {
    wakeWindow: { min: 105, max: 150 },
    napCount: reference.napCount ?? undefined,
  });
  assert.deepEqual(state.routine, [{ fromMonth: 4, wakeWindow: { min: 105, max: 150 } }]);
});

test("saving the reference figures removes the age's adjustment", () => {
  const adjusted = saveRoutineAge(emptyState(), 4, { wakeWindow: { min: 105, max: 150 } });
  const back = saveRoutineAge(adjusted, 4, { wakeWindow: { min: 120, max: 150 } });
  assert.deepEqual(back.routine, []);
});

test("saving what is already kept returns the same state, so nothing is written", () => {
  const adjusted = saveRoutineAge(emptyState(), 4, { wakeWindow: { min: 105, max: 150 } });
  assert.equal(saveRoutineAge(adjusted, 4, { wakeWindow: { min: 105, max: 150 } }), adjusted);
  const empty = emptyState();
  assert.equal(saveRoutineAge(empty, 4, { wakeWindow: { min: 120, max: 150 } }), empty);
});

test("a span that cannot be kept refuses the whole save", () => {
  const state = emptyState();
  const next = saveRoutineAge(state, 4, {
    wakeWindow: { min: 105, max: 150 },
    nightSleep: { min: 700, max: 600 },
  });
  assert.equal(next, state);
});

test("an unknown age, or a field the age has no figure for, is not kept", () => {
  const state = emptyState();
  assert.equal(saveRoutineAge(state, 3.5, { wakeWindow: { min: 1, max: 2 } }), state);
  assert.equal(saveRoutineAge(state, 13, { napCount: { min: 1, max: 1 } }), state);
});

test("ages stay in reference order", () => {
  let state = saveRoutineAge(emptyState(), 8, { wakeWindow: { min: 170, max: 200 } });
  state = saveRoutineAge(state, 1, { wakeWindow: { min: 70, max: 90 } });
  assert.deepEqual(
    state.routine.map((item) => item.fromMonth),
    [1, 8],
  );
});

test("edits from a sheet keep a field another tab saved since the sheet opened", () => {
  // Another tab set night sleep for 4–5 months after this sheet read the reference.
  const fresh = saveRoutineAge(emptyState(), 4, { nightSleep: { min: 540, max: 660 } });
  const next = applyRoutineEdits(fresh, 4, { wakeWindow: { min: 105, max: 135 } });
  assert.deepEqual(next.routine, [
    { fromMonth: 4, wakeWindow: { min: 105, max: 135 }, nightSleep: { min: 540, max: 660 } },
  ]);
});

test("a first window of zero is not saved, and one stored before does not stop another figure", () => {
  const state = emptyState();
  assert.equal(applyRoutineEdits(state, 4, { wakeWindow: { min: 0, max: 135 } }), state);
  const old = { ...state, routine: [{ fromMonth: 4, wakeWindow: { min: 0, max: 135 } }] };
  assert.deepEqual(applyRoutineEdits(old, 4, { nightSleep: { min: 540, max: 660 } }).routine, [
    { fromMonth: 4, wakeWindow: { min: 0, max: 135 }, nightSleep: { min: 540, max: 660 } },
  ]);
});

test("whether edits change anything is read from the figures, not from the state's identity", () => {
  const adjusted = saveRoutineAge(emptyState(), 4, { wakeWindow: { min: 105, max: 135 } });
  assert.equal(routineEditsChange(adjusted, 4, { wakeWindow: { min: 105, max: 135 } }), false);
  assert.equal(routineEditsChange(adjusted, 4, {}), false);
  assert.equal(routineEditsChange(adjusted, 4, { wakeWindow: { min: 120, max: 150 } }), true);
  // A refused span is a change: the save is tried and refused, never taken for "nothing to do".
  assert.equal(routineEditsChange(emptyState(), 4, { nightSleep: { min: 700, max: 600 } }), true);
  assert.equal(applyRoutineEdits(emptyState(), 4, { nightSleep: { min: 700, max: 600 } }).routine.length, 0);
});
