import assert from "node:assert/strict";
import { test } from "vitest";
import type { BreastEntry } from "@/daybook/domain/types.ts";
import { feedSides } from "./feed-sides.ts";

const feed = (sides: ("left" | "right")[]): BreastEntry => ({
  id: "b",
  kind: "breast",
  startedAt: "2026-09-28T10:00:00.000Z",
  endedAt: null,
  runs: sides.map((side) => ({ side, startedAt: "2026-09-28T10:00:00.000Z", endedAt: null })),
  note: "",
});

test("a running side is the one to keep, and the other is offered", () => {
  assert.deepEqual(feedSides(feed(["left", "right"]), "left", "right"), { resume: "left", other: "right" });
  assert.deepEqual(feedSides(feed(["left"]), "right", "left"), { resume: "right", other: "left" });
});

test("a paused feed resumes on its last side", () => {
  assert.deepEqual(feedSides(feed(["left", "right"]), null, "left"), { resume: "right", other: "left" });
});

test("with no runs or no feed the suggested side is used", () => {
  assert.deepEqual(feedSides(feed([]), null, "right"), { resume: "right", other: "left" });
  assert.deepEqual(feedSides(null, null, "left"), { resume: "left", other: "right" });
});
