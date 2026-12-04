import assert from "node:assert/strict";
import { test } from "vitest";
import type { LogState } from "@/naptap/domain/types.ts";
import {
  LOG_KEY,
  emptyState,
  loadLog,
  parseLog,
  saveLog,
} from "./storage.ts";

type MemoryStorage = {
  data: Map<string, string>;
  throwOnSet?: boolean;
};

function createStorage(initial: Record<string, string> = {}): MemoryStorage {
  return { data: new Map(Object.entries(initial)) };
}

function storageApi(
  memory: MemoryStorage,
  hooks?: { getItem?: (key: string) => void; setItem?: (key: string) => void },
) {
  return {
    getItem(key: string) {
      hooks?.getItem?.(key);
      return memory.data.has(key) ? memory.data.get(key)! : null;
    },
    setItem(key: string, value: string) {
      if (memory.throwOnSet) throw new Error("quota");
      hooks?.setItem?.(key);
      memory.data.set(key, value);
    },
  };
}

test("emptyState returns Portuguese defaults", () => {
  assert.deepEqual(emptyState(), {
    locale: "pt",
    skyTheme: "auto",
    baby: { name: "", birthDate: null },
    routine: [],
    reminders: [],
    eventTypes: [],
    entries: [],
  });
});

test("loadLog returns an empty log when the key is missing", () => {
  const memory = createStorage();
  const result = loadLog(storageApi(memory));
  assert.equal(result.recovered, false);
  assert.deepEqual(result.state, emptyState());
  assert.deepEqual(result.state.entries, []);
  assert.equal(result.state.baby.name, "");
});

test("C5 saveLog omits the sample seed", () => {
  const memory = createStorage();
  const saved = saveLog(emptyState(), storageApi(memory));
  assert.equal(saved, true);
  const raw = memory.data.get(LOG_KEY) ?? "";
  const parsed = JSON.parse(raw) as Record<string, unknown>;
  assert.equal(Object.hasOwn(parsed, "seed"), false);
  assert.equal(raw.includes("isaac-2026-09-28"), false);
});

test("C6 loadLog keeps a sleep saved with the sample seed", () => {
  const memory = createStorage({
    [LOG_KEY]: JSON.stringify({
      version: 1,
      seed: "isaac-2026-09-28",
      locale: "pt",
      baby: { name: "", birthDate: null },
      entries: [
        {
          id: "sleep-1",
          kind: "sleep",
          startedAt: "2026-09-28T08:00:00.000Z",
          endedAt: "2026-09-28T09:00:00.000Z",
          note: "",
        },
      ],
    }),
  });
  const result = loadLog(storageApi(memory));
  assert.equal(result.recovered, false);
  assert.equal(result.state.entries.length, 1);
  assert.equal(result.state.entries[0]?.id, "sleep-1");
  assert.equal(result.state.entries[0]?.kind, "sleep");
});

test("loadLog keeps a log saved without a sample seed", () => {
  const memory = createStorage({
    [LOG_KEY]: JSON.stringify({
      version: 1,
      locale: "en",
      baby: { name: "Old", birthDate: null },
      entries: [],
    }),
  });
  const result = loadLog(storageApi(memory));
  assert.equal(result.recovered, false);
  assert.equal(result.state.baby.name, "Old");
  assert.equal(result.state.locale, "en");
  assert.deepEqual(result.state.entries, []);
});

test("loadLog returns recovered when JSON cannot be parsed", () => {
  const memory = createStorage({ [LOG_KEY]: "{" });
  const result = loadLog(storageApi(memory));
  assert.equal(result.recovered, true);
  assert.deepEqual(result.state, emptyState());
});

test("parseLog defaults missing locale to Portuguese", () => {
  const state = parseLog({
    version: 1,
    baby: { name: "", birthDate: null },
    entries: [],
  });
  assert.ok(state);
  assert.equal(state.locale, "pt");
});

test("parseLog keeps a sleep's pause and drops one that is not a positive number", () => {
  const sleepWith = (id: string, pausedMs: unknown) => ({
    id,
    kind: "sleep",
    startedAt: "2026-09-28T14:00:00.000Z",
    endedAt: "2026-09-28T15:00:00.000Z",
    pausedMs,
    note: "",
  });
  const state = parseLog({
    version: 1,
    locale: "en",
    baby: { name: "", birthDate: null },
    entries: [
      sleepWith("a", 300_000),
      sleepWith("b", -5),
      sleepWith("c", "soon"),
      sleepWith("d", 0),
    ],
  });
  assert.ok(state);
  const pauses = state.entries.map((entry) => (entry.kind === "sleep" ? entry.pausedMs : "n/a"));
  assert.deepEqual(pauses, [300_000, undefined, undefined, undefined]);
});

test("parseLog keeps a sleep's chosen kind and drops one it does not know", () => {
  const sleepWith = (id: string, sleepKind: unknown) => ({
    id,
    kind: "sleep",
    startedAt: "2026-09-28T14:00:00.000Z",
    endedAt: "2026-09-28T15:00:00.000Z",
    sleepKind,
    note: "",
  });
  const state = parseLog({
    version: 1,
    locale: "en",
    baby: { name: "", birthDate: null },
    entries: [sleepWith("a", "nap"), sleepWith("b", "night"), sleepWith("c", "evening"), sleepWith("d", undefined)],
  });
  assert.ok(state);
  const kinds = state.entries.map((entry) => (entry.kind === "sleep" ? entry.sleepKind : "n/a"));
  assert.deepEqual(kinds, ["nap", "night", undefined, undefined]);
  assert.equal("sleepKind" in (state.entries[3] ?? {}), false);
});

test("parseLog drops unknown entry kinds", () => {
  const state = parseLog({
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

test("parseLog drops duplicate ids", () => {
  const entry = {
    id: "sleep-1",
    kind: "sleep",
    startedAt: "2026-09-28T14:00:00.000Z",
    endedAt: null,
    note: "",
  };
  const state = parseLog({
    version: 1,
    locale: "pt",
    baby: { name: "", birthDate: null },
    entries: [entry, entry],
  });
  assert.ok(state);
  assert.equal(state.entries.length, 1);
});

test("parseLog drops a breast entry with two open runs", () => {
  const state = parseLog({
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

test("saveLog stores the log payload", () => {
  const memory = createStorage();
  const state: LogState = {
    locale: "en",
    skyTheme: "auto",
    baby: { name: "Isaac", birthDate: "2026-04-22" },
    routine: [],
    reminders: [],
    eventTypes: [],
    entries: [],
  };
  assert.equal(saveLog(state, storageApi(memory)), true);
  const raw = memory.data.get(LOG_KEY);
  assert.ok(raw);
  assert.equal(JSON.parse(raw!).locale, "en");
  assert.equal(JSON.parse(raw!).baby.name, "Isaac");
});

test("saveLog returns false when setItem throws", () => {
  const memory = createStorage();
  memory.throwOnSet = true;
  assert.equal(saveLog(emptyState(), storageApi(memory)), false);
  assert.equal(memory.data.has(LOG_KEY), false);
});

test("LOG_KEY is the isolated storage key of the log", () => {
  assert.equal(LOG_KEY, "naptap.log.v1");
});

test("saveLog writes only the log key on success", () => {
  const memory = createStorage();
  const setKeys: string[] = [];
  const state: LogState = {
    locale: "en",
    skyTheme: "auto",
    baby: { name: "Isaac", birthDate: "2026-04-22" },
    routine: [],
    reminders: [],
    eventTypes: [],
    entries: [],
  };
  assert.equal(saveLog(state, storageApi(memory, { setItem: (key) => setKeys.push(key) })), true);
  assert.deepEqual(setKeys, [LOG_KEY]);
  assert.equal(memory.data.has(LOG_KEY), true);
});

test("loadLog round-trips a saved English locale", () => {
  const memory = createStorage();
  const state: LogState = {
    locale: "en",
    skyTheme: "auto",
    baby: { name: "", birthDate: null },
    routine: [],
    reminders: [],
    eventTypes: [],
    entries: [],
  };
  assert.equal(saveLog(state, storageApi(memory)), true);
  const loaded = loadLog(storageApi(memory));
  assert.equal(loaded.recovered, false);
  assert.equal(loaded.state.locale, "en");
});

test("loadLog reads only the log key when it is missing", () => {
  const memory = createStorage();
  const getKeys: string[] = [];
  loadLog(storageApi(memory, { getItem: (key) => getKeys.push(key) }));
  assert.deepEqual(getKeys, [LOG_KEY]);
});

test("parseLog keeps a custom event type and drops an entry whose type is missing", () => {
  const state = parseLog({
    version: 1,
    locale: "pt",
    baby: { name: "", birthDate: null },
    routine: [],
    reminders: [],
    eventTypes: [
      { id: "type-bath", name: "  Banho  ", icon: "bath" },
      { id: "type-bad", name: "Nope", icon: "rocket" },
      { id: "type-bath", name: "Duplicate", icon: "star" },
    ],
    entries: [
      {
        id: "custom-1",
        kind: "custom",
        typeId: "type-bath",
        at: "2026-09-28T16:00:00.000Z",
        note: "warm",
      },
      {
        id: "custom-2",
        kind: "custom",
        typeId: "missing",
        at: "2026-09-28T17:00:00.000Z",
        note: "",
      },
    ],
  });
  assert.ok(state);
  assert.deepEqual(state.eventTypes, [
    { id: "type-bath", name: "Banho", icon: "bath", timed: false },
  ]);
  assert.equal(state.entries.length, 1);
  assert.equal(state.entries[0]?.kind, "custom");
});

test("parseLog keeps a known event type colour and drops white or an unknown one", () => {
  const state = parseLog({
    version: 1,
    locale: "pt",
    baby: { name: "", birthDate: null },
    routine: [],
    reminders: [],
    eventTypes: [
      { id: "type-a", name: "A", icon: "bath", color: "blue" },
      { id: "type-b", name: "B", icon: "bath", color: "white" },
      { id: "type-c", name: "C", icon: "bath", color: "#ff0000" },
      { id: "type-d", name: "D", icon: "bath", color: "__proto__" },
    ],
    entries: [],
  });
  assert.ok(state);
  assert.deepEqual(state.eventTypes, [
    { id: "type-a", name: "A", icon: "bath", color: "blue", timed: false },
    { id: "type-b", name: "B", icon: "bath", timed: false },
    { id: "type-c", name: "C", icon: "bath", timed: false },
    { id: "type-d", name: "D", icon: "bath", timed: false },
  ]);
});

test("parseLog keeps an amount only on a type that takes one, and only one the store can hold", () => {
  const at = "2026-09-28T16:00:00.000Z";
  const state = parseLog({
    version: 1,
    locale: "pt",
    baby: { name: "", birthDate: null },
    routine: [],
    reminders: [],
    eventTypes: [
      { id: "type-bottle", name: "Biberão", icon: "bottle", amount: true },
      { id: "type-bath", name: "Banho", icon: "bath", amount: "yes" },
    ],
    entries: [
      { id: "e1", kind: "custom", typeId: "type-bottle", at, amount: { value: 90, unit: "ml" }, note: "" },
      { id: "e2", kind: "custom", typeId: "type-bottle", at, amount: { value: -1, unit: "ml" }, note: "" },
      { id: "e3", kind: "custom", typeId: "type-bottle", at, amount: { value: 2, unit: "lb" }, note: "" },
      { id: "e4", kind: "custom", typeId: "type-bath", at, amount: { value: 2, unit: "ml" }, note: "" },
    ],
  });
  assert.ok(state);
  assert.equal(state.eventTypes[0]?.amount, true);
  assert.equal("amount" in (state.eventTypes[1] ?? {}), false);
  const amounts = state.entries.map((entry) => (entry.kind === "custom" ? entry.amount ?? null : null));
  assert.deepEqual(amounts, [{ value: 90, unit: "ml" }, null, null, null]);
});

test("parseLog keeps a custom entry of either shape, whatever the type's timer flag says now", () => {
  const state = parseLog({
    version: 1,
    locale: "pt",
    baby: { name: "", birthDate: null },
    routine: [],
    reminders: [],
    eventTypes: [
      { id: "type-bath", name: "Banho", icon: "bath", timed: false },
      { id: "type-walk", name: "Passeio", icon: "baby", timed: true },
    ],
    entries: [
      { id: "instant-on-timed", kind: "custom", typeId: "type-walk", at: "2026-09-28T16:00:00.000Z", note: "" },
      {
        id: "timer-on-instant",
        kind: "custom",
        typeId: "type-bath",
        startedAt: "2026-09-28T16:00:00.000Z",
        endedAt: "2026-09-28T16:30:00.000Z",
        note: "",
      },
      { id: "bad", kind: "custom", typeId: "type-walk", note: "" },
    ],
  });
  assert.ok(state);
  assert.deepEqual(
    state.entries.map((entry) => (entry.kind === "custom" ? [entry.id, entry.mode] : null)),
    [
      ["instant-on-timed", "instant"],
      ["timer-on-instant", "timer"],
    ],
  );
});

test("saveLog round-trips a custom event type", () => {
  const memory = createStorage();
  const state: LogState = {
    locale: "pt",
    skyTheme: "auto",
    baby: { name: "", birthDate: null },
    routine: [],
    reminders: [],
    eventTypes: [{ id: "type-bath", name: "Banho", icon: "bath", timed: false }],
    entries: [
      {
        id: "custom-1",
        kind: "custom",
        mode: "instant",
        typeId: "type-bath",
        at: "2026-09-28T16:00:00.000Z",
        note: "",
      },
    ],
  };
  assert.equal(saveLog(state, storageApi(memory)), true);
  const loaded = loadLog(storageApi(memory));
  assert.deepEqual(loaded.state.eventTypes, state.eventTypes);
  assert.deepEqual(loaded.state.entries, state.entries);
});

test("loadLog defaults to Portuguese even when the browser language is English", () => {
  const memory = createStorage();
  const originalNavigator = globalThis.navigator;
  Object.defineProperty(globalThis, "navigator", {
    configurable: true,
    value: { language: "en-US" },
  });
  try {
    const result = loadLog(storageApi(memory));
    assert.equal(result.state.locale, "pt");
  } finally {
    Object.defineProperty(globalThis, "navigator", {
      configurable: true,
      value: originalNavigator,
    });
  }
});

test("sky theme round-trips, and a missing or unknown theme loads as auto", () => {
  const memory = createStorage();
  const api = storageApi(memory);
  assert.equal(saveLog({ ...emptyState(), skyTheme: "dusk" }, api), true);
  assert.equal(loadLog(api).state.skyTheme, "dusk");
  assert.equal(parseLog({ version: 1, entries: [] })?.skyTheme, "auto");
  assert.equal(parseLog({ version: 1, skyTheme: "neon", entries: [] })?.skyTheme, "auto");
});

test("parseLog keeps a medicine amount of two decimals as stored and drops one with more", () => {
  const med = (id: string, amount: number) => ({
    id,
    kind: "medicine",
    at: "2026-03-01T09:00:00.000Z",
    name: "Vit",
    amount,
    unit: "ml",
    note: "",
  });
  const state = parseLog({
    locale: "pt",
    entries: [med("a", 0.29), med("b", 1.1), med("c", 1.005), med("d", 0.001), med("e", 1e-9), med("f", 1.000000005)],
  });
  assert.ok(state);
  assert.deepEqual(
    state.entries.map((entry) => [entry.id, entry.kind === "medicine" ? entry.amount : null]),
    [
      ["a", 0.29],
      ["b", 1.1],
    ],
  );
});

test("saveLog round-trips the parent's routine adjustments", () => {
  const memory = createStorage();
  const state: LogState = {
    ...emptyState(),
    routine: [{ fromMonth: 4, wakeWindow: { min: 105, max: 135 } }],
  };
  assert.equal(saveLog(state, storageApi(memory)), true);
  const loaded = loadLog(storageApi(memory));
  assert.equal(loaded.recovered, false);
  assert.deepEqual(loaded.state.routine, [{ fromMonth: 4, wakeWindow: { min: 105, max: 135 } }]);
});

test("parseLog reads a log saved before the routine existed with no adjustments", () => {
  const state = parseLog({ version: 1, entries: [] });
  assert.ok(state);
  assert.deepEqual(state.routine, []);
});
