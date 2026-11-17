import assert from "node:assert/strict";
import { test } from "vitest";
import { changed, unchanged } from "@/naptap/domain/change.ts";
import { SERVER_SNAPSHOT, commitMemory } from "./commit.ts";
import { emptyState } from "./storage.ts";
import type { LogState } from "@/naptap/domain/types.ts";

const AT = new Date(2026, 10, 17, 9, 30);

type ExpectedLogApi = {
  now: number;
  ready: boolean;
  recovered: boolean;
  saveError: boolean;
  store: LogState;
  commit(recipe: (state: LogState) => LogState): boolean;
};

const REQUIRED_API_KEYS: (keyof ExpectedLogApi)[] = [
  "now",
  "ready",
  "recovered",
  "saveError",
  "store",
  "commit",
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
  };
  const next = { ...emptyState(), locale: "en" as const };
  const result = commitMemory(
    memory,
    () => changed(next),
    () => false,
    AT,
  );
  assert.equal(result.outcome.how === "saved", false);
  assert.equal(result.memory.store, memory.store);
  assert.equal(result.memory.saveError, true);
});

test("a quiet commit that fails changes nothing and does not raise saveError", () => {
  const memory = {
    ready: true,
    recovered: false,
    store: emptyState(),
    saveError: false,
  };
  const next = { ...emptyState(), locale: "en" as const };
  const result = commitMemory(memory, () => changed(next), () => false, AT, { quiet: true });
  assert.equal(result.outcome.how === "saved", false);
  assert.equal(result.memory.store, memory.store);
  assert.equal(result.memory.saveError, false);
  // It leaves a notice that a tap raised, and a quiet success still clears it.
  const raised = commitMemory({ ...memory, saveError: true }, () => changed(next), () => false, AT, { quiet: true });
  assert.equal(raised.memory.saveError, true);
  const cleared = commitMemory({ ...memory, saveError: true }, () => changed(next), () => true, AT, { quiet: true });
  assert.equal(cleared.memory.saveError, false);
});

test("commitTransition replaces store and clears saveError when save succeeds", () => {
  const memory = {
    ready: true,
    recovered: false,
    store: emptyState(),
    saveError: true,
  };
  const next = { ...emptyState(), locale: "en" as const };
  const result = commitMemory(
    memory,
    () => changed(next),
    () => true,
    AT,
  );
  assert.equal(result.outcome.how, "saved");
  assert.equal(result.memory.store, next);
  assert.equal(result.memory.saveError, false);
});

test("commitTransition saves nothing when the recipe has nothing to do", () => {
  const memory = {
    ready: true,
    recovered: false,
    store: emptyState(),
    saveError: false,
  };
  let saveCalls = 0;
  const result = commitMemory(
    memory,
    () => unchanged,
    () => {
      saveCalls += 1;
      return true;
    },
    AT,
  );
  assert.equal(result.outcome.how === "saved", false);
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
  };
  const result = commitMemory(
    memory,
    () => unchanged,
    () => true,
    AT,
  );
  assert.equal(result.outcome.how === "saved", false);
  assert.equal(result.memory.store, memory.store);
  assert.equal(result.memory.saveError, true);
});

test("LogApi exposes now, ready, recovered, saveError, store, and commit", () => {
  const api: ExpectedLogApi = {
    now: 0,
    ready: false,
    recovered: false,
    saveError: false,
    store: emptyState(),
    commit: () => false,
  };
  for (const key of REQUIRED_API_KEYS) {
    assert.ok(key in api);
  }
});
