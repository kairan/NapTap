import assert from "node:assert/strict";
import { test } from "vitest";
import { adoptSavedState, commitState } from "./commit.ts";
import { emptyState } from "./storage.ts";
import type { LogState } from "@/naptap/domain/types.ts";

const AT = new Date(2026, 10, 17, 9, 30);

function stateWithLocale(locale: "pt" | "en"): LogState {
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
    AT,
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
    AT,
    true,
  );
  assert.equal(result.state, state);
  assert.equal(result.saveError, true);
  assert.equal(result.saved, false);
});

test("commitState replaces memory and clears save error when save succeeds", () => {
  const state = emptyState();
  const next = stateWithLocale("en");
  const result = commitState(state, () => next, () => true, AT);
  assert.equal(result.state, next);
  assert.equal(result.saveError, false);
  assert.equal(result.saved, true);
});

test("commitState keeps memory and sets save error when save fails", () => {
  const state = emptyState();
  const next = stateWithLocale("en");
  const result = commitState(state, () => next, () => false, AT);
  assert.equal(result.state, state);
  assert.equal(result.saveError, true);
  assert.equal(result.saved, false);
});

test("commitState hands the recipe the instant it was given, for a tap to stamp", () => {
  let seen: Date | null = null;
  commitState(emptyState(), (current, at) => {
    seen = at;
    return current;
  }, () => true, AT);
  assert.equal(seen, AT);
});

test("adoptSavedState follows another tab's save and keeps the rest of the memory", () => {
  const memory = {
    ready: true,
    recovered: false,
    store: emptyState(),
    saveError: true,
  };
  const saved = { ...emptyState(), locale: "en" as const };
  const next = adoptSavedState(memory, { state: saved, recovered: false });
  assert.equal(next?.store, saved);
  assert.equal(next?.saveError, true);
});

test("adoptSavedState ignores a save that matches or is damaged", () => {
  const memory = {
    ready: true,
    recovered: false,
    store: emptyState(),
    saveError: false,
  };
  assert.ok(adoptSavedState(memory, { state: emptyState(), recovered: false }) === null);
  assert.ok(
    adoptSavedState(memory, { state: { ...emptyState(), locale: "en" }, recovered: true }) === null,
  );
});
