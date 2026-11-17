import assert from "node:assert/strict";
import { test } from "vitest";
import { entryEndMs, entrySpan, entryStartMs, isRunning, isTimed } from "./entry-span.ts";
import type { LogEntry } from "./types.ts";

const at = (minute: number) => new Date(2026, 10, 17, 9, minute).toISOString();
const ms = (minute: number) => Date.parse(at(minute));
const now = new Date(ms(30));

const entries: Record<string, LogEntry> = {
  sleep: { id: "s", kind: "sleep", startedAt: at(0), endedAt: null, note: "" },
  feed: { id: "b", kind: "breast", startedAt: at(1), endedAt: at(9), runs: [], note: "" },
  timer: { id: "t", kind: "custom", mode: "timer", typeId: "bath", startedAt: at(2), endedAt: at(4), note: "" },
  instant: { id: "i", kind: "custom", mode: "instant", typeId: "bottle", at: at(3), note: "" },
  diaper: { id: "d", kind: "diaper", at: at(5), condition: "wet", note: "" },
  medicine: { id: "m", kind: "medicine", at: at(6), name: "Vit D", amount: 1, unit: "drops", note: "" },
  health: { id: "h", kind: "health", at: at(7), title: "", note: "" },
};

test("a sleep, a feed and a custom timer are spans; every other entry is an instant", () => {
  assert.deepEqual(
    Object.entries(entries).map(([name, entry]) => [name, isTimed(entry), entrySpan(entry).shape]),
    [
      ["sleep", true, "span"],
      ["feed", true, "span"],
      ["timer", true, "span"],
      ["instant", false, "instant"],
      ["diaper", false, "instant"],
      ["medicine", false, "instant"],
      ["health", false, "instant"],
    ],
  );
});

test("a span starts at its start and ends at its end, or now while it runs; an instant is both", () => {
  assert.deepEqual(entrySpan(entries.sleep), { shape: "span", startMs: ms(0), endMs: null });
  assert.equal(entryEndMs(entries.sleep, now), ms(30));
  assert.equal(entryEndMs(entries.feed, now), ms(9));
  assert.equal(entryStartMs(entries.timer), ms(2));
  assert.equal(entryStartMs(entries.instant), ms(3));
  assert.equal(entryEndMs(entries.diaper, now), ms(5));
  assert.deepEqual(
    Object.values(entries).filter(isRunning).map((entry) => entry.id),
    ["s"],
  );
});
