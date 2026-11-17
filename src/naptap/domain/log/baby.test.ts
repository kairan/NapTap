import assert from "node:assert/strict";
import { test } from "vitest";
import { emptyState } from "@/naptap/storage/storage.ts";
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

test("saveBaby trims and cuts the name at eighty characters", () => {
  const longName = `  ${"n".repeat(90)}  `;
  const state = saveBaby(emptyState(), { name: longName, birthDate: null }, today);
  assert.equal(state.baby.name.length, 80);
  assert.equal(state.baby.name, "n".repeat(80));
});
