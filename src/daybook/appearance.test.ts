import assert from "node:assert/strict";
import { test } from "vitest";
import { skyAppearance, skyPhase } from "./appearance.ts";
import type { DaybookEntry } from "./types.ts";

const noon = new Date(2026, 0, 2, 12, 0, 0);

test("no entries → day", () => {
  assert.equal(skyAppearance([], noon), "day");
});

test("a finished sleep → day", () => {
  const entries: DaybookEntry[] = [
    {
      id: "1",
      kind: "sleep",
      startedAt: "2026-01-01T20:00:00.000Z",
      endedAt: "2026-01-02T06:00:00.000Z",
      note: "",
    },
  ];
  assert.equal(skyAppearance(entries, noon), "day");
});

test("an open sleep → night", () => {
  const entries: DaybookEntry[] = [
    {
      id: "1",
      kind: "sleep",
      startedAt: "2026-01-01T20:00:00.000Z",
      endedAt: null,
      note: "",
    },
  ];
  assert.equal(skyAppearance(entries, noon), "night");
});

test("an open breast session and no open sleep → day", () => {
  const entries: DaybookEntry[] = [
    {
      id: "1",
      kind: "breast",
      startedAt: "2026-01-01T10:00:00.000Z",
      endedAt: null,
      runs: [{ side: "left", startedAt: "2026-01-01T10:00:00.000Z", endedAt: null }],
      note: "",
    },
  ];
  assert.equal(skyAppearance(entries, noon), "day");
});

test("a finished sleep plus an open sleep → night", () => {
  const entries: DaybookEntry[] = [
    {
      id: "1",
      kind: "sleep",
      startedAt: "2026-01-01T20:00:00.000Z",
      endedAt: "2026-01-02T06:00:00.000Z",
      note: "",
    },
    {
      id: "2",
      kind: "sleep",
      startedAt: "2026-01-02T13:00:00.000Z",
      endedAt: null,
      note: "",
    },
  ];
  assert.equal(skyAppearance(entries, noon), "night");
});

test("the clock picks the sky when no sleep is open", () => {
  const at = (hour: number, minute = 0) => new Date(2026, 8, 28, hour, minute, 0);
  assert.equal(skyPhase(at(5, 59)), "night");
  assert.equal(skyPhase(at(6)), "dawn");
  assert.equal(skyPhase(at(8, 59)), "dawn");
  assert.equal(skyPhase(at(9)), "day");
  assert.equal(skyPhase(at(16, 59)), "day");
  assert.equal(skyPhase(at(17)), "dusk");
  assert.equal(skyPhase(at(18, 40)), "dusk");
  assert.equal(skyPhase(at(21)), "night");
  assert.equal(skyPhase(at(0)), "night");
  assert.equal(skyAppearance([], at(3)), "night");
  assert.equal(skyAppearance([], at(18, 40)), "dusk");
});

test("an open sleep is night at any hour", () => {
  const entries: DaybookEntry[] = [
    {
      id: "1",
      kind: "sleep",
      startedAt: "2026-01-02T11:30:00.000Z",
      endedAt: null,
      note: "",
    },
  ];
  assert.equal(skyAppearance(entries, noon), "night");
});

test("a chosen theme pins the sky, even over an open sleep", () => {
  const entries: DaybookEntry[] = [
    { id: "1", kind: "sleep", startedAt: "2026-01-02T11:30:00.000Z", endedAt: null, note: "" },
  ];
  const threeAm = new Date(2026, 8, 28, 3, 0, 0);
  assert.equal(skyAppearance([], threeAm, "day"), "day");
  assert.equal(skyAppearance(entries, noon, "dusk"), "dusk");
  assert.equal(skyAppearance([], threeAm, "auto"), "night");
});
