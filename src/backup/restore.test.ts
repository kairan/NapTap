import assert from "node:assert/strict";
import { test } from "vitest";
import { emptyState } from "@/daybook/storage/storage.ts";
import type { DaybookState } from "@/daybook/domain/types.ts";
import { restoreInto } from "./restore.ts";
import { snapshotJson, snapshotOf } from "./snapshot.ts";

const backup: DaybookState = {
  ...emptyState(),
  baby: { name: "Lia", birthDate: "2026-05-01" },
  eventTypes: [{ id: "t1", name: "Banho", icon: "bath", timed: false }],
  entries: [{ id: "a", kind: "diaper", at: "2026-10-20T08:00:00.000Z", condition: "wet", note: "" }],
};

test("restore keeps the device: an English phone with the night sky stays that way", () => {
  const phone: DaybookState = { ...emptyState(), locale: "en", skyTheme: "night" };
  const restored = restoreInto(phone, snapshotJson(snapshotOf(backup)));
  assert.ok(restored !== null);
  assert.equal(restored.locale, "en");
  assert.equal(restored.skyTheme, "night");
  assert.deepEqual(restored.baby, backup.baby);
  assert.deepEqual(restored.eventTypes, backup.eventTypes);
  assert.deepEqual(restored.entries, backup.entries);
});

test("restore replaces the phone's log, it does not merge", () => {
  const phone: DaybookState = {
    ...emptyState(),
    baby: { name: "Outro", birthDate: null },
    entries: [{ id: "z", kind: "health", at: "2026-10-21T08:00:00.000Z", title: "Febre", note: "" }],
  };
  const restored = restoreInto(phone, snapshotJson(snapshotOf(backup)));
  assert.deepEqual(restored?.entries.map((entry) => entry.id), ["a"]);
  assert.equal(restored?.baby.name, "Lia");
});

test("restore repairs a backup through the parser and refuses one it cannot read", () => {
  const damaged = JSON.stringify({
    version: 1,
    baby: backup.baby,
    eventTypes: [],
    entries: [{ id: "bad", kind: "sleep" }, ...backup.entries],
  });
  const restored = restoreInto(emptyState(), damaged);
  assert.deepEqual(restored?.entries.map((entry) => entry.id), ["a"]);
  assert.ok(restoreInto(emptyState(), "{not json") === null);
  assert.ok(restoreInto(emptyState(), JSON.stringify({ version: 2 })) === null);
});
