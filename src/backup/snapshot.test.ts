import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { test } from "vitest";
import { emptyState, parseLog } from "@/naptap/storage/storage.ts";
import type { LogState } from "@/naptap/domain/types.ts";
import { hashState, sha256Hex, snapshotJson, snapshotOf, summarizeSnapshot } from "./snapshot.ts";

const withEntries: LogState = {
  ...emptyState(),
  baby: { name: "Lia", birthDate: "2026-05-01" },
  eventTypes: [{ id: "t1", name: "Banho", icon: "bath", timed: false }],
  entries: [
    { id: "a", kind: "diaper", at: "2026-10-20T08:00:00.000Z", condition: "wet", note: "" },
    {
      id: "b",
      kind: "sleep",
      startedAt: "2026-10-21T01:00:00.000Z",
      endedAt: null,
      note: "",
    },
    { id: "c", kind: "custom", mode: "instant", typeId: "t1", at: "2026-10-19T08:00:00.000Z", note: "" },
  ],
};

test("sha256Hex matches node's sha256 for short, block-edge and long text", () => {
  for (const text of ["", "abc", "a".repeat(55), "a".repeat(56), "a".repeat(64), "ç🙂".repeat(500)]) {
    assert.equal(sha256Hex(text), createHash("sha256").update(text).digest("hex"));
  }
});

test("the hash ignores language, sky and the baby, and follows the log", () => {
  const same = hashState({ ...withEntries, locale: "en", skyTheme: "night" });
  assert.equal(same, hashState(withEntries));
  const renamed = hashState({ ...withEntries, baby: { name: "Outra", birthDate: null } });
  assert.equal(renamed, hashState(withEntries));
  const changed = hashState({ ...withEntries, entries: withEntries.entries.slice(1) });
  assert.notEqual(changed, hashState(withEntries));
});

// ADR 0008: the name and birth date never leave the phone. This reads the text that is uploaded,
// so a field added back to the snapshot has to come through here and fail.
test("the uploaded text holds no baby name and no birth date", () => {
  const json = snapshotJson(snapshotOf(withEntries));
  assert.ok(!json.includes("Lia"));
  assert.ok(!json.includes("2026-05-01"));
  assert.ok(!("baby" in JSON.parse(json)));
});

test("a log in memory and the same log read back from storage have one hash", () => {
  // A resumed sleep has pausedMs after note in memory, and the parser puts it before.
  const resumed: LogState = {
    ...emptyState(),
    entries: [
      { id: "s", kind: "sleep", startedAt: "2026-10-21T01:00:00.000Z", endedAt: null, note: "", pausedMs: 60_000 },
      { id: "z", kind: "sleep", startedAt: "2026-10-20T01:00:00.000Z", endedAt: null, note: "", pausedMs: 0 },
    ],
  };
  const saved = parseLog(JSON.parse(snapshotJson(snapshotOf(resumed)))) as LogState;
  assert.notEqual(snapshotJson(snapshotOf(resumed)), snapshotJson(snapshotOf(saved)));
  assert.equal(hashState(resumed), hashState(saved));
});

test("snapshotJson fixes the field order", () => {
  const json = snapshotJson(snapshotOf(withEntries));
  assert.deepEqual(Object.keys(JSON.parse(json)), ["version", "eventTypes", "entries"]);
});

test("summarizeSnapshot counts entries and finds the newest one", () => {
  assert.deepEqual(summarizeSnapshot(snapshotOf(emptyState())), {
    entryCount: 0,
    latestEntryAt: null,
    adjustedAges: 0,
  });
  assert.deepEqual(summarizeSnapshot(snapshotOf(withEntries)), {
    entryCount: 3,
    latestEntryAt: "2026-10-21T01:00:00.000Z",
    adjustedAges: 0,
  });
  const routine = [
    { fromMonth: 2, wakeWindow: { min: 90, max: 135 } },
    { fromMonth: 4, wakeWindow: { min: 105, max: 135 } },
  ];
  assert.equal(summarizeSnapshot(snapshotOf({ ...withEntries, routine })).adjustedAges, 2);
});

test("the routine figures are in the copy and the hash, and a log without them hashes as before", () => {
  const adjusted: LogState = {
    ...withEntries,
    routine: [{ fromMonth: 4, wakeWindow: { min: 105, max: 135 } }],
  };
  assert.notEqual(hashState(adjusted), hashState(withEntries));
  const json = JSON.parse(snapshotJson(snapshotOf(adjusted)));
  assert.deepEqual(Object.keys(json), ["version", "eventTypes", "entries", "routine"]);
  assert.deepEqual(json.routine, adjusted.routine);
  // No changed figure: no key, so a copy made before ADR 0010 still matches and is not re-uploaded.
  const before = JSON.stringify({ version: 1, eventTypes: withEntries.eventTypes, entries: withEntries.entries });
  assert.equal(snapshotJson(snapshotOf(withEntries)), before);
  assert.equal(hashState(withEntries), sha256Hex(before));
});

test("a stored figure equal to the reference hashes like no figure at all", () => {
  const same: LogState = { ...withEntries, routine: [{ fromMonth: 4, wakeWindow: { min: 120, max: 150 } }] };
  assert.equal(hashState(same), hashState(withEntries));
});

test("routine figures in memory and read back from storage have one hash", () => {
  const adjusted: LogState = {
    ...emptyState(),
    // Key order the parser does not keep: it writes fromMonth first and the fields in its order.
    routine: [{ wakeWindow: { max: 135, min: 105 }, fromMonth: 4 } as LogState["routine"][number]],
  };
  const saved = parseLog(JSON.parse(snapshotJson(snapshotOf(adjusted)))) as LogState;
  assert.equal(hashState(adjusted), hashState(saved));
});
