import assert from "node:assert/strict";
import { test } from "vitest";
import { changed, refused, unchanged } from "@/naptap/domain/change.ts";
import { adoptSavedState, commitState } from "./commit.ts";
import { emptyState } from "./storage.ts";
import type { LogState } from "@/naptap/domain/types.ts";

const AT = new Date(2026, 10, 17, 9, 30);

function stateWithLocale(locale: "pt" | "en"): LogState {
  return { ...emptyState(), locale };
}

test("nothing to do saves nothing, keeps the notice as it was, and answers ok", () => {
  const state = emptyState();
  let saveCalls = 0;
  const save = () => {
    saveCalls += 1;
    return true;
  };
  const result = commitState(state, () => unchanged, save, AT, true);
  assert.equal(saveCalls, 0);
  assert.equal(result.state, state);
  assert.equal(result.saveError, true);
  assert.deepEqual(result.outcome, { ok: true, how: "unchanged" });
});

test("a refusal saves nothing and hands back its reason, not a storage failure", () => {
  const state = emptyState();
  const result = commitState(state, () => refused("form.timeFuture"), () => true, AT);
  assert.equal(result.state, state);
  assert.equal(result.saveError, false);
  assert.deepEqual(result.outcome, { ok: false, how: "refused", problem: "form.timeFuture" });
});

test("a change that saves replaces the log and clears the notice", () => {
  const next = stateWithLocale("en");
  const result = commitState(emptyState(), () => changed(next), () => true, AT, true);
  assert.equal(result.state, next);
  assert.equal(result.saveError, false);
  assert.deepEqual(result.outcome, { ok: true, how: "saved" });
});

test("a change the store does not take keeps the log and raises the notice", () => {
  const state = emptyState();
  const result = commitState(state, () => changed(stateWithLocale("en")), () => false, AT);
  assert.equal(result.state, state);
  assert.equal(result.saveError, true);
  assert.deepEqual(result.outcome, { ok: false, how: "storage" });
});

test("commitState hands the recipe the instant it was given, for a tap to stamp", () => {
  let seen: Date | null = null;
  commitState(emptyState(), (current, at) => {
    seen = at;
    return changed(current);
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
