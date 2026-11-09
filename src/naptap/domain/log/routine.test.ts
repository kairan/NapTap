import assert from "node:assert/strict";
import { test } from "vitest";
import { emptyState } from "@/naptap/storage/storage.ts";
import { referenceAge } from "../routine.ts";
import { saveRoutineAge } from "./routine.ts";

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
