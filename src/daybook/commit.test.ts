import assert from "node:assert/strict";
import { test } from "vitest";
import { commitState } from "./commit.ts";
import { emptyState } from "./storage.ts";
import type { DaybookState } from "./types.ts";

function stateWithLocale(locale: "pt" | "en"): DaybookState {
  return { ...emptyState(), locale };
}

test("commitState skips save when the recipe returns the same state", () => {
  const state = emptyState();
  let saveCalls = 0;
  const result = commitState(
    state,
    (current) => current,
    () => {
      saveCalls += 1;
      return true;
    },
  );
  assert.equal(saveCalls, 0);
  assert.equal(result.state, state);
  assert.equal(result.saveError, false);
  assert.equal(result.saved, false);
});

test("commitState keeps save error when the recipe returns the same state", () => {
  const state = emptyState();
  const result = commitState(
    state,
    (current) => current,
    () => true,
    true,
  );
  assert.equal(result.state, state);
  assert.equal(result.saveError, true);
  assert.equal(result.saved, false);
});

test("commitState replaces memory and clears save error when save succeeds", () => {
  const state = emptyState();
  const next = stateWithLocale("en");
  const result = commitState(state, () => next, () => true);
  assert.equal(result.state, next);
  assert.equal(result.saveError, false);
  assert.equal(result.saved, true);
});

test("commitState keeps memory and sets save error when save fails", () => {
  const state = emptyState();
  const next = stateWithLocale("en");
  const result = commitState(state, () => next, () => false);
  assert.equal(result.state, state);
  assert.equal(result.saveError, true);
  assert.equal(result.saved, false);
});
