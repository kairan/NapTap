import assert from "node:assert/strict";
import { test } from "vitest";
import { emptyState } from "@/naptap/storage/storage.ts";
import * as babyChanges from "./baby.ts";
import { saveBaby } from "./test-support.ts";

const today = new Date(2026, 8, 28, 12, 0);

test("saveBaby keeps the previous birth date when the new date is in the future", () => {
  const state = saveBaby(
    {
      ...emptyState(),
      baby: { name: "Isaac", birthDate: "2026-04-22" },
    },
    { name: "Isaac", birthDate: "2026-12-01" },
    today,
  );
  assert.equal(state.baby.birthDate, "2026-04-22");
});

test("saveBaby refuses a name it would have to trim or cut, and stores one of eighty as given", () => {
  for (const name of [" Leo", "Leo ", "n".repeat(81)]) {
    assert.deepEqual(babyChanges.saveBaby(emptyState(), { name, birthDate: null }, today), {
      kind: "refused",
      problem: "log.invalid",
    });
  }
  assert.equal(saveBaby(emptyState(), { name: "n".repeat(80), birthDate: null }, today).baby.name, "n".repeat(80));
  assert.equal(saveBaby(emptyState(), { name: "", birthDate: null }, today).baby.name, "");
});
