import assert from "node:assert/strict";
import { test } from "vitest";
import type { BreastEntry, DaybookEntry } from "./types.ts";
import { nextBreastSide } from "./next-side.ts";

function iso(y: number, m: number, d: number, h: number, min: number): string {
  return new Date(y, m, d, h, min).toISOString();
}

function breast(
  id: string,
  startedAt: string,
  endedAt: string | null,
  runs: BreastEntry["runs"],
): BreastEntry {
  return { id, kind: "breast", startedAt, endedAt, runs, note: "" };
}

test("no entries → null", () => {
  const entries: readonly DaybookEntry[] = [];
  assert.equal(nextBreastSide(entries), null);
});

test("only an open breast session whose last run is left → null", () => {
  const entries: readonly DaybookEntry[] = [
    breast(iso(2026, 9, 11, 10, 0), iso(2026, 9, 11, 10, 0), null, [
      { side: "left", startedAt: iso(2026, 9, 11, 10, 0), endedAt: null },
    ]),
  ];
  assert.equal(nextBreastSide(entries), null);
});

test("one completed session whose only run is left → right", () => {
  const entries: readonly DaybookEntry[] = [
    breast(iso(2026, 9, 11, 10, 0), iso(2026, 9, 11, 10, 0), iso(2026, 9, 11, 10, 15), [
      {
        side: "left",
        startedAt: iso(2026, 9, 11, 10, 0),
        endedAt: iso(2026, 9, 11, 10, 15),
      },
    ]),
  ];
  assert.equal(nextBreastSide(entries), "right");
});

test("one completed session whose only run is right → left", () => {
  const entries: readonly DaybookEntry[] = [
    breast(iso(2026, 9, 11, 10, 0), iso(2026, 9, 11, 10, 0), iso(2026, 9, 11, 10, 15), [
      {
        side: "right",
        startedAt: iso(2026, 9, 11, 10, 0),
        endedAt: iso(2026, 9, 11, 10, 15),
      },
    ]),
  ];
  assert.equal(nextBreastSide(entries), "left");
});

test("one completed session with a left run then a right run that ends later → left", () => {
  const entries: readonly DaybookEntry[] = [
    breast(iso(2026, 9, 11, 10, 0), iso(2026, 9, 11, 10, 0), iso(2026, 9, 11, 10, 30), [
      {
        side: "left",
        startedAt: iso(2026, 9, 11, 10, 0),
        endedAt: iso(2026, 9, 11, 10, 10),
      },
      {
        side: "right",
        startedAt: iso(2026, 9, 11, 10, 10),
        endedAt: iso(2026, 9, 11, 10, 30),
      },
    ]),
  ];
  assert.equal(nextBreastSide(entries), "left");
});

test("two completed sessions: older ending on left, newer ending on right → left", () => {
  const entries: readonly DaybookEntry[] = [
    breast(iso(2026, 9, 11, 8, 0), iso(2026, 9, 11, 8, 0), iso(2026, 9, 11, 8, 20), [
      {
        side: "left",
        startedAt: iso(2026, 9, 11, 8, 0),
        endedAt: iso(2026, 9, 11, 8, 20),
      },
    ]),
    breast(iso(2026, 9, 11, 10, 0), iso(2026, 9, 11, 10, 0), iso(2026, 9, 11, 10, 25), [
      {
        side: "right",
        startedAt: iso(2026, 9, 11, 10, 0),
        endedAt: iso(2026, 9, 11, 10, 25),
      },
    ]),
  ];
  assert.equal(nextBreastSide(entries), "left");
});
