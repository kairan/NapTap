import assert from "node:assert/strict";
import { test } from "vitest";
import { BACKUP_KEY, clearBackupRecord, loadBackupRecord, parseBackupRecord, saveBackupRecord } from "./record.ts";

function memoryStorage() {
  const items = new Map<string, string>();
  return {
    items,
    getItem: (key: string) => items.get(key) ?? null,
    setItem: (key: string, value: string) => void items.set(key, value),
    removeItem: (key: string) => void items.delete(key),
  };
}

test("a phone with no record is not linked", () => {
  assert.ok(loadBackupRecord(memoryStorage()) === null);
});

test("saves and loads under its own key, and clearing unlinks", () => {
  const storage = memoryStorage();
  const record = {
    accountId: "acc",
    version: 2,
    uploadedHash: "h",
    pending: { hash: "p", baseVersion: 2 },
    uploadedAt: "2026-10-22T14:32:00.000Z",
  };
  assert.equal(saveBackupRecord(record, storage), true);
  assert.deepEqual([...storage.items.keys()], [BACKUP_KEY]);
  assert.deepEqual(loadBackupRecord(storage), record);
  clearBackupRecord(storage);
  assert.ok(loadBackupRecord(storage) === null);
});

test("a damaged record reads as not linked", () => {
  const storage = memoryStorage();
  storage.setItem(BACKUP_KEY, "{not json");
  assert.ok(loadBackupRecord(storage) === null);
  assert.ok(parseBackupRecord({ accountId: "", version: 1 }) === null);
  assert.ok(parseBackupRecord({ accountId: "a", version: -1 }) === null);
  assert.deepEqual(parseBackupRecord({ accountId: "a", version: 1, pending: { hash: 1 } }), {
    accountId: "a",
    version: 1,
    uploadedHash: null,
    pending: null,
    uploadedAt: null,
  });
});

test("a failing write reports false", () => {
  const storage = { ...memoryStorage(), setItem: () => { throw new Error("full"); } };
  assert.equal(saveBackupRecord({ accountId: "a", version: 0, uploadedHash: null, pending: null, uploadedAt: null }, storage), false);
});
