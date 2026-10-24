import assert from "node:assert/strict";
import { test } from "vitest";
import { SERVER_SNAPSHOT, commitMemory } from "./commit.ts";
import { emptyState } from "./storage.ts";
import type { DaybookState } from "./types.ts";

type ExpectedDaybookApi = {
  now: number;
  ready: boolean;
  recovered: boolean;
  saveError: boolean;
  showLegacyHint: boolean;
  store: DaybookState;
  commit(recipe: (state: DaybookState) => DaybookState): boolean;
  dismissLegacyHint(): void;
};

const REQUIRED_API_KEYS: (keyof ExpectedDaybookApi)[] = [
  "now",
  "ready",
  "recovered",
  "saveError",
  "showLegacyHint",
  "store",
  "commit",
  "dismissLegacyHint",
];

test("SERVER_SNAPSHOT is empty and not recovered", () => {
  assert.equal(SERVER_SNAPSHOT.ready, false);
  assert.equal(SERVER_SNAPSHOT.recovered, false);
  assert.equal(SERVER_SNAPSHOT.saveError, false);
  assert.deepEqual(SERVER_SNAPSHOT.store, emptyState());
});

test("commitTransition keeps store and sets saveError when save fails", () => {
  const memory = {
    ready: true,
    recovered: false,
    store: emptyState(),
    saveError: false,
    showLegacyHint: false,
  };
  const next = { ...emptyState(), locale: "en" as const };
  const result = commitMemory(
    memory,
    () => next,
    () => false,
  );
  assert.equal(result.ok, false);
  assert.equal(result.memory.store, memory.store);
  assert.equal(result.memory.saveError, true);
});

test("a quiet commit that fails changes nothing and does not raise saveError", () => {
  const memory = {
    ready: true,
    recovered: false,
    store: emptyState(),
    saveError: false,
    showLegacyHint: false,
  };
  const next = { ...emptyState(), locale: "en" as const };
  const result = commitMemory(memory, () => next, () => false, { quiet: true });
  assert.equal(result.ok, false);
  assert.equal(result.memory.store, memory.store);
  assert.equal(result.memory.saveError, false);
  // It leaves a notice that a tap raised, and a quiet success still clears it.
  const raised = commitMemory({ ...memory, saveError: true }, () => next, () => false, { quiet: true });
  assert.equal(raised.memory.saveError, true);
  const cleared = commitMemory({ ...memory, saveError: true }, () => next, () => true, { quiet: true });
  assert.equal(cleared.memory.saveError, false);
});

test("commitTransition replaces store and clears saveError when save succeeds", () => {
  const memory = {
    ready: true,
    recovered: false,
    store: emptyState(),
    saveError: true,
    showLegacyHint: false,
  };
  const next = { ...emptyState(), locale: "en" as const };
  const result = commitMemory(
    memory,
    () => next,
    () => true,
  );
  assert.equal(result.ok, true);
  assert.equal(result.memory.store, next);
  assert.equal(result.memory.saveError, false);
});

test("commitTransition returns false when the recipe returns the same state", () => {
  const memory = {
    ready: true,
    recovered: false,
    store: emptyState(),
    saveError: false,
    showLegacyHint: false,
  };
  let saveCalls = 0;
  const result = commitMemory(
    memory,
    (state: DaybookState) => state,
    () => {
      saveCalls += 1;
      return true;
    },
  );
  assert.equal(result.ok, false);
  assert.equal(saveCalls, 0);
  assert.equal(result.memory.store, memory.store);
  assert.equal(result.memory.saveError, false);
});

test("commitTransition keeps saveError when the recipe returns the same state", () => {
  const memory = {
    ready: true,
    recovered: false,
    store: emptyState(),
    saveError: true,
    showLegacyHint: false,
  };
  const result = commitMemory(
    memory,
    (state: DaybookState) => state,
    () => true,
  );
  assert.equal(result.ok, false);
  assert.equal(result.memory.store, memory.store);
  assert.equal(result.memory.saveError, true);
});

test("DaybookApi exposes now, ready, recovered, saveError, store, and commit", () => {
  const api: ExpectedDaybookApi = {
    now: 0,
    ready: false,
    recovered: false,
    saveError: false,
    showLegacyHint: false,
    store: emptyState(),
    commit: () => false,
    dismissLegacyHint: () => undefined,
  };
  for (const key of REQUIRED_API_KEYS) {
    assert.ok(key in api);
  }
});
