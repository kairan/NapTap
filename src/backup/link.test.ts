import assert from "node:assert/strict";
import { test } from "vitest";
import { emptyState } from "@/naptap/storage/storage.ts";
import type { LogState } from "@/naptap/domain/types.ts";
import { clearLog, newRecord, planLink, recordForSession } from "./link.ts";
import { hashState, snapshotJson, snapshotOf, summarizeSnapshot } from "./snapshot.ts";

const withLog: LogState = {
  ...emptyState(),
  locale: "en",
  skyTheme: "night",
  baby: { name: "Lia", birthDate: "2026-05-01" },
  entries: [{ id: "a", kind: "diaper", at: "2026-10-20T08:00:00.000Z", condition: "wet", note: "" }],
};
const server = {
  kind: "ok" as const,
  version: 3,
  hash: hashState(withLog),
  body: snapshotJson(snapshotOf(withLog)),
  summary: summarizeSnapshot(snapshotOf(withLog)),
};

test("signs in, the phone has a log, the server has none: ask Copy or Start empty", () => {
  assert.deepEqual(planLink(withLog, { kind: "none" }), { kind: "ask-copy" });
});

test("signs in, both are empty: link without asking", () => {
  assert.deepEqual(planLink(emptyState(), { kind: "none" }), { kind: "link-empty" });
});

test("signs in, the phone is empty, the server has a backup: offer Restore (a new phone)", () => {
  assert.deepEqual(planLink(emptyState(), server), {
    kind: "offer-restore",
    server: server.summary,
    version: 3,
  });
});

test("signs in, both have data and no shared version: the parent chooses", () => {
  const other: LogState = {
    ...withLog,
    entries: [],
    eventTypes: [{ id: "t1", name: "Banho", icon: "bath", timed: false }],
  };
  assert.deepEqual(planLink(other, server), { kind: "choose", server: server.summary, version: 3 });
});

test("a phone whose only data is an event type is not empty: it asks and it chooses", () => {
  const typesOnly: LogState = {
    ...emptyState(),
    eventTypes: [{ id: "t1", name: "Banho", icon: "bath", timed: false }],
  };
  assert.deepEqual(planLink(typesOnly, { kind: "none" }), { kind: "ask-copy" });
  assert.deepEqual(planLink(typesOnly, server), { kind: "choose", server: server.summary, version: 3 });
});

test("a phone whose only data is a baby name is empty: the cloud copy does not hold it", () => {
  const nameOnly: LogState = { ...emptyState(), baby: { name: "Lia", birthDate: "2026-05-01" } };
  assert.deepEqual(planLink(nameOnly, { kind: "none" }), { kind: "link-empty" });
  assert.deepEqual(planLink(nameOnly, server), {
    kind: "offer-restore",
    server: server.summary,
    version: 3,
  });
});

test("signs in, the backup is already this phone's log: link without asking", () => {
  assert.deepEqual(planLink(withLog, server), { kind: "link-same", version: 3 });
});

test("no plan while the server cannot be reached", () => {
  assert.ok(planLink(withLog, { kind: "failed" }) === null);
  assert.ok(planLink(withLog, { kind: "unauthorized" }) === null);
});

test("a record for another account is not reused", () => {
  const record = newRecord("first", withLog, 4);
  assert.ok(recordForSession(record, "second") === null);
  assert.equal(recordForSession(record, "first"), record);
  assert.ok(recordForSession(null, "first") === null);
});

test("a phone whose only data is routine figures is not empty: a restore would replace them", () => {
  const routineOnly: LogState = {
    ...emptyState(),
    routine: [{ fromMonth: 4, wakeWindow: { min: 105, max: 135 } }],
  };
  assert.deepEqual(planLink(routineOnly, { kind: "none" }), { kind: "ask-copy" });
  assert.deepEqual(planLink(routineOnly, server), { kind: "choose", server: server.summary, version: 3 });
});

test("Start empty keeps the phone's language, sky and baby and links with the empty log's hash", () => {
  const cleared = clearLog({ ...withLog, routine: [{ fromMonth: 4, wakeWindow: { min: 105, max: 135 } }] });
  assert.deepEqual(cleared.routine, []);
  assert.equal(cleared.locale, "en");
  assert.equal(cleared.skyTheme, "night");
  assert.deepEqual(cleared.entries, []);
  assert.deepEqual(cleared.baby, withLog.baby);
  const record = newRecord("acc", cleared);
  assert.equal(record.uploadedHash, hashState(emptyState()));
  assert.equal(record.version, 0);
});

test("Start empty keeps the reminders of the built-in kinds, whose types do not go", () => {
  const cleared = clearLog({
    ...withLog,
    eventTypes: [{ id: "t1", name: "Banho", icon: "bath", timed: false }],
    reminders: [
      { target: { kind: "medicine" }, afterMs: 3 * 60 * 60_000, times: [] },
      { target: { kind: "custom", typeId: "t1" }, times: ["19:00"] },
    ],
  });
  assert.deepEqual(cleared.reminders, [{ target: { kind: "medicine" }, afterMs: 3 * 60 * 60_000, times: [] }]);
  const record = newRecord("acc", cleared);
  assert.equal(record.uploadedHash, hashState(emptyState()));
  assert.equal(record.version, 0);
});
