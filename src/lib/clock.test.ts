import assert from "node:assert/strict";
import { test } from "vitest";
import {
  centerStatus,
  clockMarkers,
  fractionFromNoon,
  nextNapAt,
  sleepArcsOnDay,
  wakeWindowMs,
} from "./clock";
import type { BottleEntry, BreastEntry, SleepEntry } from "./types";

test("fractionFromNoon puts noon at 0 and 18:00 a quarter-turn later", () => {
  assert.equal(fractionFromNoon(new Date(2026, 8, 24, 12, 0)), 0);
  assert.equal(fractionFromNoon(new Date(2026, 8, 24, 18, 0)), 0.25);
  assert.equal(fractionFromNoon(new Date(2026, 8, 24, 0, 0)), 0.5);
  assert.equal(fractionFromNoon(new Date(2026, 8, 24, 6, 0)), 0.75);
});

test("overnight sleep is clipped to this morning on today's clock", () => {
  const sleep: SleepEntry = {
    id: "s1",
    kind: "sleep",
    startedAt: new Date(2026, 8, 23, 22, 0).toISOString(),
    endedAt: new Date(2026, 8, 24, 6, 0).toISOString(),
    sleepKind: "night",
    note: "",
  };
  const now = new Date(2026, 8, 24, 10, 0);
  const arcs = sleepArcsOnDay([sleep], now, now);
  assert.equal(arcs.length, 1);
  assert.ok(arcs[0]);
  assert.ok(Math.abs(arcs[0].startFraction - 0.5) < 0.001);
  assert.ok(Math.abs(arcs[0].lengthFraction - 0.25) < 0.001);
});

test("a nap that crosses noon becomes two arcs", () => {
  const sleep: SleepEntry = {
    id: "s2",
    kind: "sleep",
    startedAt: new Date(2026, 8, 24, 11, 0).toISOString(),
    endedAt: new Date(2026, 8, 24, 13, 0).toISOString(),
    sleepKind: "nap",
    note: "",
  };
  const now = new Date(2026, 8, 24, 15, 0);
  const arcs = sleepArcsOnDay([sleep], now, now);
  assert.equal(arcs.length, 2);
  const total = arcs.reduce((sum, arc) => sum + arc.lengthFraction, 0);
  assert.ok(Math.abs(total - 2 / 24) < 0.001);
});

test("wake window grows with age", () => {
  const now = new Date(2026, 8, 24, 12, 0);
  assert.equal(wakeWindowMs("2026-09-10", now), 45 * 60 * 1000);
  assert.equal(wakeWindowMs("2026-04-24", now), 2 * 60 * 60 * 1000);
  assert.equal(wakeWindowMs(null, now), 2 * 60 * 60 * 1000);
});

test("center status counts the next nap from the last wake", () => {
  const sleep: SleepEntry = {
    id: "s3",
    kind: "sleep",
    startedAt: new Date(2026, 8, 24, 8, 0).toISOString(),
    endedAt: new Date(2026, 8, 24, 9, 0).toISOString(),
    sleepKind: "nap",
    note: "",
  };
  const now = new Date(2026, 8, 24, 9, 30);
  const next = nextNapAt([sleep], now, "2026-04-24");
  assert.ok(next);
  assert.equal(next.getHours(), 11);
  const status = centerStatus([sleep], now, "2026-04-24");
  assert.equal(status.eyebrow, "Second nap in");
  assert.equal(status.title, "1h30m");
});

test("an open nap shows a ticking clock", () => {
  const sleep: SleepEntry = {
    id: "s4",
    kind: "sleep",
    startedAt: new Date(2026, 8, 24, 20, 23, 0).toISOString(),
    endedAt: null,
    sleepKind: "nap",
    note: "",
  };
  const now = new Date(2026, 8, 24, 20, 23, 12);
  const status = centerStatus([sleep], now, null);
  assert.equal(status.eyebrow, "Nap in progress");
  assert.equal(status.title, "0:12");
});

test("an open bottle shows a ticking clock", () => {
  const bottle: BottleEntry = {
    id: "o1",
    kind: "bottle",
    feedType: "Breast milk",
    amount: null,
    unit: "ml",
    startedAt: new Date(2026, 8, 24, 20, 28, 0).toISOString(),
    endedAt: null,
    note: "",
  };
  const now = new Date(2026, 8, 24, 20, 28, 45);
  const status = centerStatus([bottle], now, null);
  assert.equal(status.eyebrow, "Bottle");
  assert.equal(status.title, "0:45");
});

test("bed-plan is skipped while overnight sleep is still open", () => {
  const sleep: SleepEntry = {
    id: "s-overnight",
    kind: "sleep",
    startedAt: new Date(2026, 8, 23, 22, 0).toISOString(),
    endedAt: null,
    sleepKind: "night",
    note: "",
  };
  const now = new Date(2026, 8, 24, 8, 0);
  const markers = clockMarkers([sleep], now, now, null);
  assert.ok(!markers.some((marker) => marker.kind === "bed-plan"));
});

test("an open breastfeed shows a ticking clock", () => {
  const breast: BreastEntry = {
    id: "b1",
    kind: "breast",
    side: "left",
    startedAt: new Date(2026, 8, 24, 20, 28, 0).toISOString(),
    endedAt: null,
    note: "",
  };
  const now = new Date(2026, 8, 24, 20, 29, 5);
  const status = centerStatus([breast], now, null);
  assert.equal(status.eyebrow, "Breastfeed");
  assert.equal(status.title, "1:05");
  assert.match(status.subtitle, /Left/);
});
