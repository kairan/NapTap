import assert from "node:assert/strict";
import test from "node:test";
import type { DaybookState } from "./types.ts";
import {
  DAYBOOK_KEY,
  emptyState,
  loadDaybook,
  parseDaybook,
  saveDaybook,
} from "./storage.ts";

type MemoryStorage = {
  data: Map<string, string>;
  throwOnSet?: boolean;
};

function createStorage(initial: Record<string, string> = {}): MemoryStorage {
  return { data: new Map(Object.entries(initial)) };
}

function storageApi(memory: MemoryStorage) {
  return {
    getItem(key: string) {
      return memory.data.has(key) ? memory.data.get(key)! : null;
    },
    setItem(key: string, value: string) {
      if (memory.throwOnSet) throw new Error("quota");
      memory.data.set(key, value);
    },
  };
}

test("emptyState returns Portuguese defaults", () => {
  assert.deepEqual(emptyState(), {
    locale: "pt",
    baby: { name: "", birthDate: null },
    entries: [],
  });
});

test("loadDaybook returns empty state when the key is missing", () => {
  const memory = createStorage();
  const result = loadDaybook(storageApi(memory));
  assert.equal(result.recovered, false);
  assert.deepEqual(result.state, emptyState());
});

test("loadDaybook returns recovered when JSON cannot be parsed", () => {
  const memory = createStorage({ [DAYBOOK_KEY]: "{" });
  const result = loadDaybook(storageApi(memory));
  assert.equal(result.recovered, true);
  assert.deepEqual(result.state, emptyState());
});

test("parseDaybook defaults missing locale to Portuguese", () => {
  const state = parseDaybook({
    version: 1,
    baby: { name: "", birthDate: null },
    entries: [],
  });
  assert.ok(state);
  assert.equal(state.locale, "pt");
});

test("parseDaybook drops unknown entry kinds", () => {
  const state = parseDaybook({
    version: 1,
    locale: "en",
    baby: { name: "", birthDate: null },
    entries: [
      {
        id: "sleep-1",
        kind: "sleep",
        startedAt: "2026-09-28T14:00:00.000Z",
        endedAt: null,
        note: "",
      },
      {
        id: "bottle-1",
        kind: "bottle",
        startedAt: "2026-09-28T15:00:00.000Z",
        endedAt: null,
        note: "",
      },
    ],
  });
  assert.ok(state);
  assert.equal(state.entries.length, 1);
  assert.equal(state.entries[0]?.kind, "sleep");
});

test("parseDaybook drops duplicate ids", () => {
  const entry = {
    id: "sleep-1",
    kind: "sleep",
    startedAt: "2026-09-28T14:00:00.000Z",
    endedAt: null,
    note: "",
  };
  const state = parseDaybook({
    version: 1,
    locale: "pt",
    baby: { name: "", birthDate: null },
    entries: [entry, entry],
  });
  assert.ok(state);
  assert.equal(state.entries.length, 1);
});

test("parseDaybook drops a breast entry with two open runs", () => {
  const state = parseDaybook({
    version: 1,
    locale: "pt",
    baby: { name: "", birthDate: null },
    entries: [
      {
        id: "breast-1",
        kind: "breast",
        startedAt: "2026-09-28T14:00:00.000Z",
        endedAt: null,
        note: "",
        runs: [
          {
            side: "left",
            startedAt: "2026-09-28T14:00:00.000Z",
            endedAt: null,
          },
          {
            side: "right",
            startedAt: "2026-09-28T14:05:00.000Z",
            endedAt: null,
          },
        ],
      },
      {
        id: "sleep-1",
        kind: "sleep",
        startedAt: "2026-09-28T16:00:00.000Z",
        endedAt: null,
        note: "",
      },
    ],
  });
  assert.ok(state);
  assert.equal(state.entries.length, 1);
  assert.equal(state.entries[0]?.kind, "sleep");
});

test("saveDaybook stores the daybook payload", () => {
  const memory = createStorage();
  const state: DaybookState = {
    locale: "en",
    baby: { name: "Isaac", birthDate: "2026-04-22" },
    entries: [],
  };
  assert.equal(saveDaybook(state, storageApi(memory)), true);
  const raw = memory.data.get(DAYBOOK_KEY);
  assert.ok(raw);
  assert.equal(JSON.parse(raw!).locale, "en");
  assert.equal(JSON.parse(raw!).baby.name, "Isaac");
});

test("saveDaybook returns false when setItem throws", () => {
  const memory = createStorage();
  memory.throwOnSet = true;
  assert.equal(saveDaybook(emptyState(), storageApi(memory)), false);
  assert.equal(memory.data.has(DAYBOOK_KEY), false);
});

test("saveDaybook does not write naptap.v1", () => {
  const memory = createStorage();
  memory.throwOnSet = true;
  saveDaybook(emptyState(), storageApi(memory));
  assert.equal(memory.data.has("naptap.v1"), false);
});
