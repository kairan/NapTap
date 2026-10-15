import assert from "node:assert/strict";
import { test } from "vitest";
import { feedCountOnDay, lastFeedLabel, sleepMsOnDay } from "./entries";
import { parseStore } from "./storage";
import { applyTimeOfDay, applyTimeOfDayRelative, inferSleepKind } from "./time";
import type { BottleEntry, BreastEntry, SleepEntry } from "./types";

test("applyTimeOfDay keeps the same calendar day", () => {
  const started = new Date(2026, 8, 24, 17, 29, 12).toISOString();
  const next = applyTimeOfDay(started, "18:05");
  assert.ok(next);
  const date = new Date(next);
  assert.equal(date.getHours(), 18);
  assert.equal(date.getMinutes(), 5);
  assert.equal(date.getDate(), 24);
});

test("applyTimeOfDayRelative rolls end past midnight", () => {
  const start = new Date(2026, 8, 24, 22, 0).toISOString();
  const now = new Date(2026, 8, 24, 23, 30).toISOString();
  const next = applyTimeOfDayRelative(now, "06:00", start, "end");
  assert.ok(next);
  const date = new Date(next);
  assert.equal(date.getFullYear(), 2026);
  assert.equal(date.getMonth(), 8);
  assert.equal(date.getDate(), 25);
  assert.equal(date.getHours(), 6);
  assert.equal(date.getMinutes(), 0);
});

test("applyTimeOfDayRelative rolls start back across midnight", () => {
  const end = new Date(2026, 8, 25, 6, 0).toISOString();
  const startedAt = new Date(2026, 8, 25, 6, 0).toISOString();
  const next = applyTimeOfDayRelative(startedAt, "22:00", end, "start");
  assert.ok(next);
  const date = new Date(next);
  assert.equal(date.getFullYear(), 2026);
  assert.equal(date.getMonth(), 8);
  assert.equal(date.getDate(), 24);
  assert.equal(date.getHours(), 22);
  assert.equal(date.getMinutes(), 0);
});

test("applyTimeOfDayRelative keeps same-day end without extra roll", () => {
  const start = new Date(2026, 8, 24, 14, 0).toISOString();
  const endedAt = new Date(2026, 8, 24, 16, 0).toISOString();
  const next = applyTimeOfDayRelative(endedAt, "15:30", start, "end");
  assert.ok(next);
  const date = new Date(next);
  assert.equal(date.getFullYear(), 2026);
  assert.equal(date.getMonth(), 8);
  assert.equal(date.getDate(), 24);
  assert.equal(date.getHours(), 15);
  assert.equal(date.getMinutes(), 30);
});

test("inferSleepKind treats evening and early morning as night", () => {
  assert.equal(inferSleepKind(new Date(2026, 8, 24, 21, 0)), "night");
  assert.equal(inferSleepKind(new Date(2026, 8, 24, 2, 30)), "night");
  assert.equal(inferSleepKind(new Date(2026, 8, 24, 5, 59)), "night");
  assert.equal(inferSleepKind(new Date(2026, 8, 24, 6, 0)), "nap");
  assert.equal(inferSleepKind(new Date(2026, 8, 24, 18, 59)), "nap");
  assert.equal(inferSleepKind(new Date(2026, 8, 24, 19, 0)), "night");
});

test("sleep that crosses midnight counts on both days", () => {
  const sleep: SleepEntry = {
    id: "s1",
    kind: "sleep",
    startedAt: new Date(2026, 8, 23, 22, 0).toISOString(),
    endedAt: new Date(2026, 8, 24, 6, 0).toISOString(),
    sleepKind: "night",
    note: "",
  };
  const now = new Date(2026, 8, 24, 10, 0);
  assert.equal(sleepMsOnDay([sleep], new Date(2026, 8, 24, 12, 0), now), 6 * 60 * 60 * 1000);
  assert.equal(sleepMsOnDay([sleep], new Date(2026, 8, 23, 12, 0), now), 2 * 60 * 60 * 1000);
});

test("feed count uses the finish time and ignores sleep", () => {
  const breast: BreastEntry = {
    id: "b1",
    kind: "breast",
    side: "left",
    startedAt: new Date(2026, 8, 23, 23, 40).toISOString(),
    endedAt: new Date(2026, 8, 24, 0, 10).toISOString(),
    note: "",
  };
  const bottle: BottleEntry = {
    id: "o1",
    kind: "bottle",
    feedType: "Formula",
    amount: 4,
    unit: "oz",
    startedAt: new Date(2026, 8, 24, 8, 0).toISOString(),
    endedAt: new Date(2026, 8, 24, 8, 0).toISOString(),
    note: "",
  };
  const ongoing: BreastEntry = {
    id: "b2",
    kind: "breast",
    side: "right",
    startedAt: new Date(2026, 8, 24, 9, 0).toISOString(),
    endedAt: null,
    note: "",
  };
  const now = new Date(2026, 8, 24, 9, 5);
  const today = new Date(2026, 8, 24, 15, 0);
  assert.equal(feedCountOnDay([breast, bottle, ongoing], today, now), 3);
  assert.equal(lastFeedLabel([breast, bottle, ongoing], now), "Now");
  assert.equal(feedCountOnDay([breast], new Date(2026, 8, 23, 12, 0), now), 0);
});

test("legacy bottles with at become finished timers", () => {
  const at = new Date(2026, 8, 24, 8, 0).toISOString();
  const store = parseStore({
    version: 1,
    entries: [
      {
        id: "o1",
        kind: "bottle",
        feedType: "Formula",
        amount: 120,
        unit: "ml",
        at,
        note: "",
      },
    ],
  });
  assert.equal(store?.entries.length, 1);
  const bottle = store?.entries[0];
  assert.equal(bottle?.kind, "bottle");
  if (bottle?.kind !== "bottle") return;
  assert.equal(bottle.startedAt, at);
  assert.equal(bottle.endedAt, at);
  assert.equal(bottle.amount, 120);
});

test("an open bottle counts as now and as a feed today", () => {
  const bottle: BottleEntry = {
    id: "o2",
    kind: "bottle",
    feedType: "Breast milk",
    amount: null,
    unit: "ml",
    startedAt: new Date(2026, 8, 24, 9, 0).toISOString(),
    endedAt: null,
    note: "",
  };
  const now = new Date(2026, 8, 24, 9, 5);
  const today = new Date(2026, 8, 24, 15, 0);
  assert.equal(feedCountOnDay([bottle], today, now), 1);
  assert.equal(lastFeedLabel([bottle], now), "Now");
  assert.equal(feedCountOnDay([bottle], new Date(2026, 8, 23, 12, 0), now), 0);
});

test("corrupt and partial saves do not throw", () => {
  assert.ok(parseStore(null) === null);
  assert.ok(parseStore("nope") === null);
  assert.ok(parseStore({ version: 2, entries: [] }) === null);
  assert.ok(parseStore({ version: 1, entries: "bad" }) === null);
  const store = parseStore({
    version: 1,
    baby: { name: "  Sam  ", birthDate: "not-a-date" },
    entries: [
      {
        id: "s1",
        kind: "sleep",
        startedAt: new Date(2026, 8, 24, 1, 0).toISOString(),
        endedAt: null,
        sleepKind: "night",
        note: "quiet",
      },
      { kind: "nope" },
      {
        id: "s1",
        kind: "sleep",
        startedAt: new Date(2026, 8, 24, 2, 0).toISOString(),
        endedAt: null,
        sleepKind: "nap",
        note: "",
      },
    ],
  });
  assert.ok(store);
  assert.equal(store?.baby.name, "Sam");
  assert.ok(store?.baby.birthDate === null);
  assert.equal(store?.entries.length, 1);
  assert.equal(store?.entries[0]?.id, "s1");
});
