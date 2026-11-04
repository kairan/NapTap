import assert from "node:assert/strict";
import { test } from "vitest";
import type { JournalEventRow } from "@/daybook/domain/journal-layout.ts";
import { awakeGapIsShort, HOUR_PX, placeEvents, y } from "./journal-placement.ts";

const instant = (id: string, minute: number): JournalEventRow => ({
  id,
  kind: "diaper",
  minute,
  atMs: minute * 60_000,
  endMinute: null,
  endMs: null,
});

test("y places a minute at the hour height", () => {
  assert.equal(y(0), 0);
  assert.equal(y(60), HOUR_PX);
  assert.equal(y(1440), 24 * HOUR_PX);
});

test("an instant sits 14px above its pin, centred on it", () => {
  const [only] = placeEvents([instant("a", 600)]);
  assert.equal(only?.pin, y(600));
  assert.equal(only?.top, y(600) - 14);
});

test("close instants are pushed 4px apart and split the space between their tap reaches", () => {
  const [first, second] = placeEvents([instant("b", 603), instant("a", 600)]);
  assert.equal(first?.row.id, "a");
  assert.equal(second?.row.id, "b");
  assert.equal(second?.top, (first?.top ?? 0) + 28 + 4);
  assert.equal(second?.up, 2);
  assert.equal(first?.down, 2);
  assert.equal(first?.up, 8);
});

test("a gap block is short only when it is under two lines tall and under an hour", () => {
  assert.equal(awakeGapIsShort(37, 47 * 60_000), true);
  assert.equal(awakeGapIsShort(37, 61 * 60_000), false);
  assert.equal(awakeGapIsShort(38, 47 * 60_000), false);
});
