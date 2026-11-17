import assert from "node:assert/strict";
import { test } from "vitest";
import { openEntry } from "./open-entry.ts";
import type { LogEntry } from "../types.ts";

const at = (minute: number) => new Date(2026, 10, 17, 9, minute).toISOString();

test("the open entry of a kind is the running one with the latest start, even one ahead of the clock", () => {
  const entries: LogEntry[] = [
    { id: "old", kind: "sleep", startedAt: at(0), endedAt: null, note: "" },
    { id: "ahead", kind: "sleep", startedAt: at(50), endedAt: null, note: "" },
    { id: "done", kind: "sleep", startedAt: at(55), endedAt: at(58), note: "" },
    { id: "feed", kind: "breast", startedAt: at(10), endedAt: null, runs: [], note: "" },
  ];
  assert.equal(openEntry(entries, "sleep")?.id, "ahead");
  assert.equal(openEntry(entries, "breast")?.id, "feed");
});

test("a custom timer is open for its own type only, and the latest start wins there too", () => {
  const entries: LogEntry[] = [
    { id: "first", kind: "custom", mode: "timer", typeId: "bath", startedAt: at(0), endedAt: null, note: "" },
    { id: "second", kind: "custom", mode: "timer", typeId: "bath", startedAt: at(5), endedAt: null, note: "" },
    { id: "walk", kind: "custom", mode: "timer", typeId: "walk", startedAt: at(1), endedAt: at(2), note: "" },
  ];
  assert.equal(openEntry(entries, { typeId: "bath" })?.id, "second");
  assert.ok(openEntry(entries, { typeId: "walk" }) === null);
  assert.ok(openEntry(entries, "sleep") === null);
});
