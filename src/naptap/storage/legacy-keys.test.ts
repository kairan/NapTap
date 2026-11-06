import assert from "node:assert/strict";
import { test } from "vitest";
import { BACKUP_KEY } from "@/backup/record.ts";
import { INBOX_KEY } from "@/inbox/record.ts";
import { MOVED_KEYS, moveLegacyKeys } from "./legacy-keys.ts";
import { LOG_KEY } from "./storage.ts";

function memoryStorage(initial: Record<string, string> = {}, options: { failSet?: boolean } = {}) {
  const data = new Map(Object.entries(initial));
  return {
    data,
    getItem: (key: string) => (data.has(key) ? data.get(key)! : null),
    setItem: (key: string, value: string) => {
      if (options.failSet) throw new Error("quota");
      data.set(key, value);
    },
    removeItem: (key: string) => void data.delete(key),
  };
}

const [LOG, BACKUP, INBOX] = MOVED_KEYS;

test("the new names are the ones the app reads and writes", () => {
  assert.deepEqual(
    MOVED_KEYS.map(([, to]) => to),
    [LOG_KEY, BACKUP_KEY, INBOX_KEY],
  );
});

test("a log saved under the old name is there under the new one, and the old key is gone", () => {
  const storage = memoryStorage({ [LOG[0]]: '{"version":1}', [BACKUP[0]]: "b", [INBOX[0]]: "i" });
  moveLegacyKeys(storage);
  assert.deepEqual([...storage.data], [
    [LOG[1], '{"version":1}'],
    [BACKUP[1], "b"],
    [INBOX[1], "i"],
  ]);
});

test("a phone that never used the cloud copy moves only its log", () => {
  const storage = memoryStorage({ [LOG[0]]: "log" });
  moveLegacyKeys(storage);
  assert.deepEqual([...storage.data], [[LOG[1], "log"]]);
});

test("a new key that is already there wins and is not overwritten; the differing old key is left alone", () => {
  const storage = memoryStorage({ [LOG[0]]: '{"n":"stale"}', [LOG[1]]: '{"n":"current"}' });
  moveLegacyKeys(storage);
  assert.deepEqual([...storage.data], [
    [LOG[0], '{"n":"stale"}'],
    [LOG[1], '{"n":"current"}'],
  ]);
});

test("a damaged new key does not cost the old one: nothing is removed or overwritten", () => {
  const storage = memoryStorage({ [LOG[0]]: '{"version":1}', [LOG[1]]: "{" });
  moveLegacyKeys(storage);
  assert.deepEqual([...storage.data], [
    [LOG[0], '{"version":1}'],
    [LOG[1], "{"],
  ]);
});

test("both keys holding the same text (a removal that failed last time) end with the new one", () => {
  const storage = memoryStorage({ [LOG[0]]: "same", [LOG[1]]: "same" });
  moveLegacyKeys(storage);
  assert.deepEqual([...storage.data], [[LOG[1], "same"]]);
});

test("running it again changes nothing", () => {
  const storage = memoryStorage({ [LOG[0]]: "log" });
  moveLegacyKeys(storage);
  const once = [...storage.data];
  moveLegacyKeys(storage);
  assert.deepEqual([...storage.data], once);
});

test("when storage refuses the new key the old one stays, and nothing throws", () => {
  const storage = memoryStorage({ [LOG[0]]: "log" }, { failSet: true });
  moveLegacyKeys(storage);
  assert.deepEqual([...storage.data], [[LOG[0], "log"]]);
});

test("no storage at all is not an error", () => {
  assert.doesNotThrow(() => moveLegacyKeys(null));
});
