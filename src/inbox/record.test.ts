import assert from "node:assert/strict";
import { test } from "vitest";
import {
  clearInboxRecord,
  emptyInboxRecord,
  forgetApplied,
  INBOX_KEY,
  labelOf,
  loadInboxRecord,
  parseInboxRecord,
  reviseOutcome,
  saveInboxRecord,
  trimOutcomes,
  withOutcome,
  withUnacked,
  type Outcome,
} from "./record.ts";

function memoryStorage() {
  const data = new Map<string, string>();
  return {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => void data.set(key, value),
    removeItem: (key: string) => void data.delete(key),
    data,
  };
}

const NOW = Date.parse("2026-10-24T14:00:00.000Z");
const outcome = (id: string, at: string, status: Outcome["status"] = "applied"): Outcome => ({ id, status, at });

test("a saved record reads back; the key is its own, not the Daybook's", () => {
  const storage = memoryStorage();
  const record = {
    ...emptyInboxRecord("acc"),
    unacked: [{ id: "a", status: "applied" as const, synced: true }, { id: "b", status: "skipped" as const }],
    outcomes: [{ ...outcome("a", "2026-10-24T13:00:00.000Z"), heard: "mamou", label: { kind: "breast" as const, start: "2026-10-24T12:45:00.000Z", end: null, timer: true } }],
    held: [{ batchId: "x", count: 11 }],
    confirmed: ["y"],
    waiting: 3,
    lastPullAt: "2026-10-24T13:00:00.000Z",
  };
  assert.equal(saveInboxRecord(record, storage), true);
  assert.ok(storage.data.has(INBOX_KEY));
  assert.equal(INBOX_KEY, "naptap.daybook.inbox.v1");
  assert.deepEqual(loadInboxRecord(storage), record);
  clearInboxRecord(storage);
  assert.ok(loadInboxRecord(storage) === null);
});

test("a damaged record reads as nothing, and bad parts are dropped", () => {
  assert.ok(parseInboxRecord(null) === null);
  assert.ok(parseInboxRecord({ unacked: [] }) === null);
  const parsed = parseInboxRecord({
    accountId: "acc",
    unacked: [{ id: "a", status: "applied" }, { id: "b", status: "weird" }, "x"],
    outcomes: [{ id: "a", status: "nope", at: "t" }, { id: "b", status: "skipped", at: "t", reason: "overlap" }],
    held: [{ batchId: 1 }],
    confirmed: ["y", 4],
    waiting: -2,
  });
  assert.deepEqual(parsed?.unacked, [{ id: "a", status: "applied" }]);
  assert.deepEqual(parsed?.outcomes.map((o) => o.id), ["b"]);
  assert.deepEqual(parsed?.held, []);
  assert.deepEqual(parsed?.confirmed, ["y"]);
  assert.equal(parsed?.waiting, 0);
  const unreadable = { getItem: () => "{", setItem: () => undefined, removeItem: () => undefined };
  assert.ok(loadInboxRecord(unreadable) === null);
});

test("a save that fails says so", () => {
  const full = {
    getItem: () => null,
    setItem: () => {
      throw new Error("quota");
    },
    removeItem: () => undefined,
  };
  assert.equal(saveInboxRecord(emptyInboxRecord("acc"), full), false);
});

test("outcomes keep the newest 20 and nothing older than 7 days", () => {
  const many = Array.from({ length: 25 }, (_, i) => outcome(`o${i}`, "2026-10-24T13:00:00.000Z"));
  assert.equal(trimOutcomes(many, NOW).length, 20);
  assert.deepEqual(trimOutcomes(many, NOW).map((o) => o.id).slice(0, 2), ["o0", "o1"]);
  const old = [outcome("fresh", "2026-10-18T14:00:01.000Z"), outcome("stale", "2026-10-17T14:00:00.000Z")];
  assert.deepEqual(trimOutcomes(old, NOW).map((o) => o.id), ["fresh"]);
});

test("a new outcome goes first and replaces an earlier one for the same id", () => {
  let record = emptyInboxRecord("acc");
  record = withOutcome(record, outcome("a", "2026-10-24T13:00:00.000Z"), NOW);
  record = withOutcome(record, outcome("b", "2026-10-24T13:01:00.000Z"), NOW);
  record = withOutcome(record, outcome("a", "2026-10-24T13:02:00.000Z", "discarded"), NOW);
  assert.deepEqual(record.outcomes.map((o) => [o.id, o.status]), [["a", "discarded"], ["b", "applied"]]);
});

test("revising an outcome keeps what it said about the entry and drops the skip reason", () => {
  let record = withOutcome(
    emptyInboxRecord("acc"),
    { id: "a", status: "skipped", reason: "overlap", heard: "mamou", at: "t0", label: { kind: "diaper", start: "s", end: null, timer: false } },
    NOW,
  );
  record = reviseOutcome(record, "a", "discarded", "2026-10-24T13:00:00.000Z", NOW);
  assert.deepEqual(record.outcomes[0], {
    id: "a",
    status: "discarded",
    at: "2026-10-24T13:00:00.000Z",
    heard: "mamou",
    label: { kind: "diaper", start: "s", end: null, timer: false },
  });
  assert.equal(reviseOutcome(record, "missing", "expired", "t", NOW), record);
});

test("forgetting applied ids keeps skipped and discarded ones", () => {
  let record = withUnacked(emptyInboxRecord("acc"), { id: "a", status: "applied" });
  record = withUnacked(record, { id: "b", status: "skipped" });
  record = withUnacked(record, { id: "c", status: "discarded" });
  assert.deepEqual(forgetApplied(record).unacked.map((u) => u.id), ["b", "c"]);
});

test("labels name an entry without keeping it", () => {
  const typeName = (id: string) => (id === "t1" ? "Banho" : undefined);
  assert.deepEqual(
    labelOf({ id: "1", kind: "breast", startedAt: "s", endedAt: "e", runs: [], note: "" }, typeName),
    { kind: "breast", start: "s", end: "e", timer: true },
  );
  assert.deepEqual(
    labelOf({ id: "2", kind: "medicine", at: "a", name: "Paracetamol", amount: 1, unit: "ml", note: "" }, typeName),
    { kind: "medicine", name: "Paracetamol", start: "a", end: null, timer: false },
  );
  assert.deepEqual(
    labelOf({ id: "3", kind: "custom", mode: "timer", typeId: "t1", startedAt: "s", endedAt: null, note: "" }, typeName),
    { kind: "custom", name: "Banho", start: "s", end: null, timer: true },
  );
  assert.deepEqual(
    labelOf({ id: "4", kind: "custom", mode: "instant", typeId: "gone", at: "a", note: "" }, typeName),
    { kind: "custom", start: "a", end: null, timer: false },
  );
});
