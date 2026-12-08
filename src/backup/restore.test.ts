import assert from "node:assert/strict";
import { test } from "vitest";
import { emptyState } from "@/naptap/storage/storage.ts";
import type { LogState } from "@/naptap/domain/types.ts";
import { restoreInto } from "./restore.ts";
import { snapshotJson, snapshotOf } from "./snapshot.ts";

const backup: LogState = {
  ...emptyState(),
  baby: { name: "Lia", birthDate: "2026-05-01" },
  eventTypes: [{ id: "t1", name: "Banho", icon: "bath", timed: false }],
  entries: [{ id: "a", kind: "diaper", at: "2026-10-20T08:00:00.000Z", condition: "wet", note: "" }],
};

test("restore keeps the device: an English phone with the night sky stays that way", () => {
  const phone: LogState = { ...emptyState(), locale: "en", skyTheme: "night" };
  const restored = restoreInto(phone, snapshotJson(snapshotOf(backup)));
  assert.ok(restored !== null);
  assert.equal(restored.locale, "en");
  assert.equal(restored.skyTheme, "night");
  assert.deepEqual(restored.eventTypes, backup.eventTypes);
  assert.deepEqual(restored.entries, backup.entries);
});

test("restore replaces the phone's log, it does not merge", () => {
  const phone: LogState = {
    ...emptyState(),
    baby: { name: "Outro", birthDate: null },
    entries: [{ id: "z", kind: "health", at: "2026-10-21T08:00:00.000Z", title: "Febre", note: "" }],
  };
  const restored = restoreInto(phone, snapshotJson(snapshotOf(backup)));
  assert.deepEqual(restored?.entries.map((entry) => entry.id), ["a"]);
});

test("restore keeps this phone's baby, and ignores one in a backup made before ADR 0008", () => {
  const phone: LogState = { ...emptyState(), baby: { name: "Outro", birthDate: "2026-07-01" } };
  const kept = restoreInto(phone, snapshotJson(snapshotOf(backup)));
  assert.deepEqual(kept?.baby, phone.baby);
  const old = JSON.stringify({ version: 1, baby: backup.baby, eventTypes: [], entries: backup.entries });
  const restored = restoreInto(phone, old);
  assert.deepEqual(restored?.baby, phone.baby);
  assert.deepEqual(restored?.entries.map((entry) => entry.id), ["a"]);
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

test("restore brings the routine figures from the backup, and a backup without them clears the phone's", () => {
  const routine = [{ fromMonth: 4, wakeWindow: { min: 105, max: 135 } }];
  const restored = restoreInto(emptyState(), snapshotJson(snapshotOf({ ...backup, routine })));
  assert.deepEqual(restored?.routine, routine);
  const phone: LogState = { ...emptyState(), routine: [{ fromMonth: 2, wakeWindow: { min: 90, max: 135 } }] };
  assert.deepEqual(restoreInto(phone, snapshotJson(snapshotOf(backup)))?.routine, []);
});

test("restore keeps this phone's reminders, less those of a custom type the backup does not have", () => {
  const phone: LogState = {
    ...emptyState(),
    eventTypes: [{ id: "gone", name: "Vitamina", icon: "star", timed: false }],
    reminders: [
      { target: { kind: "medicine" }, times: ["20:00"] },
      { target: { kind: "custom", typeId: "t1" }, times: ["19:00"] },
      { target: { kind: "custom", typeId: "gone" }, times: ["09:00"] },
    ],
  };
  const restored = restoreInto(phone, snapshotJson(snapshotOf(backup)));
  assert.deepEqual(restored?.reminders, phone.reminders.slice(0, 2));
});
