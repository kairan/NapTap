import assert from "node:assert/strict";
import { test } from "vitest";
import { emptyState } from "@/naptap/storage/storage.ts";
import { isAsleep, nowState } from "./now-state.ts";
import { quickLog } from "./quick-log.ts";
import type { LogEntry } from "./types.ts";

function d(
  year: number,
  monthIndex: number,
  day: number,
  hour = 0,
  minute = 0,
  second = 0,
): Date {
  return new Date(year, monthIndex, day, hour, minute, second);
}

function sleep(
  id: string,
  start: Date,
  end: Date | null,
): LogEntry {
  return {
    id,
    kind: "sleep",
    startedAt: start.toISOString(),
    endedAt: end ? end.toISOString() : null,
    note: "",
  };
}

test("no entries → neutral, sinceLastFeedMs null", () => {
  const state = nowState([], d(2026, 8, 28, 10, 0));
  assert.equal(state.kind, "neutral");
  assert.ok(state.sinceLastFeedMs === null);
});

test("only completed breast session, no sleep → neutral with sinceLastFeedMs", () => {
  const start = d(2026, 8, 28, 9, 0);
  const end = d(2026, 8, 28, 9, 30);
  const now = d(2026, 8, 28, 10, 0);
  const entries: LogEntry[] = [
    {
      id: "b1",
      kind: "breast",
      startedAt: start.toISOString(),
      endedAt: end.toISOString(),
      runs: [],
      note: "",
    },
  ];
  const state = nowState(entries, now);
  assert.equal(state.kind, "neutral");
  assert.equal(state.sinceLastFeedMs, 30 * 60_000);
});

test("completed sleep ended 08:00, now 10:00 → awake", () => {
  const ended = d(2026, 8, 28, 8, 0);
  const now = d(2026, 8, 28, 10, 0);
  const state = nowState([sleep("s1", d(2026, 8, 28, 6, 0), ended)], now);
  assert.equal(state.kind, "awake");
  if (state.kind !== "awake") return;
  assert.equal(state.since, ended.toISOString());
  assert.equal(state.elapsedMs, 2 * 3_600_000);
  assert.ok(state.sinceLastFeedMs === null);
});

test("open sleep crossing midnight → sleeping, elapsed not clipped", () => {
  const start = d(2026, 8, 27, 23, 0);
  const now = d(2026, 8, 28, 2, 0);
  const state = nowState([sleep("s1", start, null)], now);
  assert.equal(state.kind, "sleeping");
  if (state.kind !== "sleeping") return;
  assert.equal(state.since, start.toISOString());
  assert.equal(state.elapsedMs, 3 * 3_600_000);
});

test("open breast with open left run → feeding, side left", () => {
  const sessionStart = d(2026, 8, 28, 14, 0);
  const runStart = d(2026, 8, 28, 15, 0);
  const now = d(2026, 8, 28, 15, 12);
  const entries: LogEntry[] = [
    {
      id: "b1",
      kind: "breast",
      startedAt: sessionStart.toISOString(),
      endedAt: null,
      runs: [
        {
          side: "left",
          startedAt: runStart.toISOString(),
          endedAt: null,
        },
      ],
      note: "",
    },
  ];
  const state = nowState(entries, now);
  assert.equal(state.kind, "feeding");
  if (state.kind !== "feeding") return;
  // `since` starts the clock `elapsedMs` measures: the running side, not the session.
  assert.deepEqual(state.feed, { phase: "running", side: "left", since: runStart.toISOString() });
  assert.equal(state.elapsedMs, 12 * 60_000);
});

test("open breast with open right run → feeding, side right", () => {
  const sessionStart = d(2026, 8, 28, 14, 0);
  const runStart = d(2026, 8, 28, 15, 0);
  const now = d(2026, 8, 28, 15, 12);
  const entries: LogEntry[] = [
    {
      id: "b1",
      kind: "breast",
      startedAt: sessionStart.toISOString(),
      endedAt: null,
      runs: [
        {
          side: "right",
          startedAt: runStart.toISOString(),
          endedAt: null,
        },
      ],
      note: "",
    },
  ];
  const state = nowState(entries, now);
  assert.equal(state.kind, "feeding");
  if (state.kind !== "feeding") return;
  assert.ok(state.feed.phase === "running" && state.feed.side === "right");
  assert.equal(state.elapsedMs, 12 * 60_000);
});

test("open breast paused after finished left run → paused, elapsed from last run end", () => {
  const sessionStart = d(2026, 8, 28, 14, 0);
  const runStart = d(2026, 8, 28, 15, 0);
  const runEnd = d(2026, 8, 28, 15, 10);
  const now = d(2026, 8, 28, 15, 14);
  const entries: LogEntry[] = [
    {
      id: "b1",
      kind: "breast",
      startedAt: sessionStart.toISOString(),
      endedAt: null,
      runs: [
        {
          side: "left",
          startedAt: runStart.toISOString(),
          endedAt: runEnd.toISOString(),
        },
      ],
      note: "",
    },
  ];
  const state = nowState(entries, now);
  assert.equal(state.kind, "feeding");
  if (state.kind !== "feeding") return;
  assert.deepEqual(state.feed, { phase: "paused", since: runEnd.toISOString() });
  assert.equal(state.elapsedMs, 4 * 60_000);
});

test("open sleep and open breast → feeding wins", () => {
  const now = d(2026, 8, 28, 15, 12);
  const entries: LogEntry[] = [
    sleep("s1", d(2026, 8, 27, 23, 0), null),
    {
      id: "b1",
      kind: "breast",
      startedAt: d(2026, 8, 28, 14, 0).toISOString(),
      endedAt: null,
      runs: [
        {
          side: "left",
          startedAt: d(2026, 8, 28, 15, 0).toISOString(),
          endedAt: null,
        },
      ],
      note: "",
    },
  ];
  const state = nowState(entries, now);
  assert.equal(state.kind, "feeding");
  if (state.kind !== "feeding") return;
  // The sleep under the feed stays reachable, by its id.
  assert.equal(state.sleepId, "s1");
});

test("feeding without an open sleep has no sleepId", () => {
  const entries: LogEntry[] = [
    {
      id: "b1",
      kind: "breast",
      startedAt: d(2026, 8, 28, 14, 0).toISOString(),
      endedAt: null,
      runs: [{ side: "left", startedAt: d(2026, 8, 28, 15, 0).toISOString(), endedAt: null }],
      note: "",
    },
  ];
  const state = nowState(entries, d(2026, 8, 28, 15, 12));
  assert.ok(state.kind === "feeding" && state.sleepId === null);
});

test("completed feed and sleep, now awake → sinceLastFeedMs from feed end", () => {
  const feedEnd = d(2026, 8, 28, 12, 0);
  const sleepEnd = d(2026, 8, 28, 13, 0);
  const now = d(2026, 8, 28, 14, 0);
  const entries: LogEntry[] = [
    {
      id: "b1",
      kind: "breast",
      startedAt: d(2026, 8, 28, 11, 0).toISOString(),
      endedAt: feedEnd.toISOString(),
      runs: [],
      note: "",
    },
    sleep("s1", d(2026, 8, 28, 12, 30), sleepEnd),
  ];
  const state = nowState(entries, now);
  assert.equal(state.kind, "awake");
  if (state.kind !== "awake") return;
  assert.equal(state.since, sleepEnd.toISOString());
  assert.equal(state.elapsedMs, 1 * 3_600_000);
  assert.equal(state.sinceLastFeedMs, 2 * 3_600_000);
});

test("isAsleep is true while sleeping and while a sleep stays open under a feed", () => {
  const base = { since: "2026-09-28T10:00:00.000Z", elapsedMs: 0, sinceLastFeedMs: null };
  assert.equal(isAsleep({ kind: "neutral", sinceLastFeedMs: null }), false);
  assert.equal(isAsleep({ kind: "awake", ...base }), false);
  assert.equal(isAsleep({ kind: "sleeping", ...base }), true);
  const feeding = { kind: "feeding" as const, feed: { phase: "running" as const, side: "left" as const, since: base.since }, elapsedMs: 0, sinceLastFeedMs: null };
  assert.equal(isAsleep({ ...feeding, sleepId: null }), false);
  assert.equal(isAsleep({ ...feeding, sleepId: "s1" }), true);
});

test("a sleep the inbox landed two minutes ahead reads as asleep, and Acordou stops it", () => {
  const now = d(2026, 10, 17, 15, 0);
  const ahead = sleep("inbox-sleep", d(2026, 10, 17, 15, 2), null);
  const state = nowState([ahead], now);
  assert.equal(state.kind, "sleeping");
  assert.equal(state.kind === "sleeping" && state.elapsedMs, 0);
  const base = emptyState();
  // Dormir agora does not start a second sleep; Acordou ends the one that is there.
  assert.equal(quickLog({ ...base, entries: [ahead] }, { type: "start-sleep" }, now).change.kind, "unchanged");
  const stopChange = quickLog({ ...base, entries: [ahead] }, { type: "stop-sleep" }, d(2026, 10, 17, 15, 5)).change;
  assert.ok(stopChange.kind === "changed");
  const stopped = stopChange.state;
  assert.ok(stopped.entries[0].kind === "sleep" && stopped.entries[0].endedAt !== null);
});

test("a feed whose running side starts ahead of the clock reads as feeding on that side", () => {
  const now = d(2026, 10, 17, 15, 0);
  const start = d(2026, 10, 17, 15, 1).toISOString();
  const feed: LogEntry = {
    id: "inbox-feed",
    kind: "breast",
    startedAt: start,
    endedAt: null,
    runs: [{ side: "left", startedAt: start, endedAt: null }],
    note: "",
  };
  const state = nowState([feed], now);
  assert.ok(state.kind === "feeding" && state.feed.phase === "running" && state.feed.side === "left" && state.elapsedMs === 0);
});

test("a paused feed whose last side ends ahead of the clock pauses from that end, and reads zero until then", () => {
  // The same rule as a start ahead of the clock (open-entry.ts): the inbox lands times up to five
  // minutes ahead, and counting the pause from an earlier side's end would overstate it.
  const now = d(2026, 10, 17, 15, 0);
  const ahead = d(2026, 10, 17, 15, 3).toISOString();
  const feed: LogEntry = {
    id: "b1",
    kind: "breast",
    startedAt: d(2026, 10, 17, 14, 30).toISOString(),
    endedAt: null,
    runs: [
      { side: "left", startedAt: d(2026, 10, 17, 14, 30).toISOString(), endedAt: d(2026, 10, 17, 14, 40).toISOString() },
      { side: "right", startedAt: d(2026, 10, 17, 14, 45).toISOString(), endedAt: ahead },
    ],
    note: "",
  };
  const state = nowState([feed], now);
  assert.ok(state.kind === "feeding");
  assert.deepEqual(state.feed, { phase: "paused", since: ahead });
  assert.equal(state.elapsedMs, 0);
});
