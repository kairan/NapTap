import assert from "node:assert/strict";
import { test } from "vitest";
import { feedPhase } from "./feed-phase.ts";
import type { BreastEntry } from "./types.ts";

const at = (minute: number) => new Date(2026, 10, 17, 9, minute).toISOString();
const feed: BreastEntry = {
  id: "b",
  kind: "breast",
  startedAt: at(0),
  endedAt: null,
  runs: [{ side: "left", startedAt: at(0), endedAt: at(5) }],
  note: "",
};

test("a feed runs on its open side, pauses from its last side's end, and ends at its end", () => {
  assert.deepEqual(feedPhase({ ...feed, runs: [...feed.runs, { side: "right", startedAt: at(7), endedAt: null }] }), {
    phase: "running",
    side: "right",
    since: at(7),
  });
  assert.deepEqual(feedPhase(feed), { phase: "paused", since: at(5) });
  assert.deepEqual(feedPhase({ ...feed, endedAt: at(9) }), { phase: "ended", endedAt: at(9) });
});
