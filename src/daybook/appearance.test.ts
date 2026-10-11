import assert from "node:assert/strict";
import { test } from "vitest";
import { skyAppearance } from "./appearance.ts";
import type { DaybookEntry } from "./types.ts";

test("no entries → day", () => {
  assert.equal(skyAppearance([]), "day");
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
  assert.equal(skyAppearance(entries), "day");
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
  assert.equal(skyAppearance(entries), "night");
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
  assert.equal(skyAppearance(entries), "day");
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
  assert.equal(skyAppearance(entries), "night");
});
