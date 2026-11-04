import assert from "node:assert/strict";
import { test } from "vitest";
import { logHasUserData } from "./dev-sample.ts";
import { emptyState } from "@/naptap/storage/storage.ts";

test("logHasUserData is false for a fresh journal", () => {
  assert.equal(logHasUserData(emptyState()), false);
});

test("logHasUserData is true when entries exist", () => {
  const state = emptyState();
  state.entries.push({
    id: "x",
    kind: "health",
    at: new Date().toISOString(),
    title: "Test",
    note: "",
  });
  assert.equal(logHasUserData(state), true);
});
