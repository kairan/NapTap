import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { test } from "vitest";
import { emptyState, parseDaybook } from "@/daybook/storage/storage.ts";
import type { DaybookState } from "@/daybook/domain/types.ts";
import { hashState, sha256Hex, snapshotJson, snapshotOf, summarizeSnapshot } from "./snapshot.ts";

const withEntries: DaybookState = {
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

test("the hash ignores language and sky, and follows the log", () => {
  const same = hashState({ ...withEntries, locale: "en", skyTheme: "night" });
  assert.equal(same, hashState(withEntries));
  const changed = hashState({ ...withEntries, baby: { name: "Lia", birthDate: null } });
  assert.notEqual(changed, hashState(withEntries));
});

test("a log in memory and the same log read back from storage have one hash", () => {
  // A resumed sleep has pausedMs after note in memory, and the parser puts it before.
  const resumed: DaybookState = {
    ...emptyState(),
    entries: [
      { id: "s", kind: "sleep", startedAt: "2026-10-21T01:00:00.000Z", endedAt: null, note: "", pausedMs: 60_000 },
      { id: "z", kind: "sleep", startedAt: "2026-10-20T01:00:00.000Z", endedAt: null, note: "", pausedMs: 0 },
    ],
  };
  const saved = parseDaybook(JSON.parse(snapshotJson(snapshotOf(resumed)))) as DaybookState;
  assert.notEqual(snapshotJson(snapshotOf(resumed)), snapshotJson(snapshotOf(saved)));
  assert.equal(hashState(resumed), hashState(saved));
});

test("snapshotJson fixes the field order", () => {
  const json = snapshotJson(snapshotOf(withEntries));
  assert.deepEqual(Object.keys(JSON.parse(json)), ["version", "baby", "eventTypes", "entries"]);
});

test("summarizeSnapshot counts entries and finds the newest one", () => {
  assert.deepEqual(summarizeSnapshot(snapshotOf(emptyState())), {
    entryCount: 0,
    latestEntryAt: null,
  });
  assert.deepEqual(summarizeSnapshot(snapshotOf(withEntries)), {
    entryCount: 3,
    latestEntryAt: "2026-10-21T01:00:00.000Z",
  });
});
