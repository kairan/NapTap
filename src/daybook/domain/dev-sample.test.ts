import assert from "node:assert/strict";
import { test } from "vitest";
import { daybookHasUserData } from "./dev-sample.ts";
import { emptyState } from "@/daybook/storage/storage.ts";

test("daybookHasUserData is false for a fresh journal", () => {
  assert.equal(daybookHasUserData(emptyState()), false);
});

test("daybookHasUserData is true when entries exist", () => {
  const state = emptyState();
  state.entries.push({
    id: "x",
    kind: "health",
    at: new Date().toISOString(),
    title: "Test",
    note: "",
  });
  assert.equal(daybookHasUserData(state), true);
});
