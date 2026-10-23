import assert from "node:assert/strict";
import { test } from "vitest";
import { emptyState } from "../daybook/storage.ts";
import type { DaybookState } from "../daybook/types.ts";
import { clearLog, newRecord, planLink, recordForSession } from "./link.ts";
import { hashState, snapshotJson, snapshotOf, summarizeSnapshot } from "./snapshot.ts";

const withLog: DaybookState = {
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

test("signs in, the server has a backup: restore or choose, never link silently", () => {
  assert.deepEqual(planLink(emptyState(), server), { kind: "server-has-backup" });
  assert.deepEqual(planLink(withLog, server), { kind: "server-has-backup" });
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

test("Start empty keeps the phone's language and sky and links with the empty log's hash", () => {
  const cleared = clearLog(withLog);
  assert.equal(cleared.locale, "en");
  assert.equal(cleared.skyTheme, "night");
  assert.deepEqual(cleared.entries, []);
  assert.equal(cleared.baby.name, "");
  const record = newRecord("acc", cleared);
  assert.equal(record.uploadedHash, hashState(emptyState()));
  assert.equal(record.version, 0);
});
