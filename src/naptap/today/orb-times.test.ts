import assert from "node:assert/strict";
import { test } from "vitest";
import type { LogEntry } from "@/naptap/domain/types.ts";
import { orbTimes } from "./orb-times.ts";

const now = new Date(2026, 11, 28, 17, 26);
const at = (hour: number, minute: number, day = 28) => new Date(2026, 11, day, hour, minute).toISOString();
const times = (entries: LogEntry[], locale: "pt" | "en" = "pt") => Object.fromEntries(orbTimes(entries, now, locale));

const sleep = (id: string, startedAt: string, endedAt: string | null): LogEntry => ({
  id,
  kind: "sleep",
  startedAt,
  endedAt,
  note: "",
});
const diaper = (id: string, when: string): LogEntry => ({ id, kind: "diaper", at: when, condition: "wet", note: "" });
const feed = (id: string, startedAt: string, endedAt: string | null): LogEntry => ({
  id,
  kind: "breast",
  startedAt,
  endedAt,
  note: "",
  runs: [
    { side: "left", startedAt, endedAt: startedAt },
    { side: "right", startedAt, endedAt },
  ],
});

test("each activity says how long ago its newest entry ended, whatever the order of the log", () => {
  assert.deepEqual(
    times([
      sleep("s2", at(14, 30), at(15, 30)),
      sleep("s1", at(9, 21), at(10, 50)),
      feed("f1", at(16, 40), at(16, 51)),
      diaper("d1", at(5, 26, 20)),
    ]),
    { sleep: "há 1h56", breast: "há 35min · D", diaper: "há 8d 12h" },
  );
});

test("a running one says so, and a feed under way names no side", () => {
  assert.deepEqual(times([sleep("s1", at(14, 30), at(15, 30)), sleep("s2", at(17, 0), null), feed("f1", at(17, 20), null)]), {
    sleep: "Em curso",
    breast: "Em curso",
  });
});

test("an entry after now does not count, and an activity with no entry has no time", () => {
  assert.deepEqual(times([diaper("d1", at(16, 26)), diaper("d2", at(18, 0)), sleep("s1", at(17, 0), at(17, 40))]), {
    diaper: "há 1h",
  });
  assert.deepEqual(times([]), {});
});

test("each custom type counts alone, an instant by its time and a timer by its end", () => {
  const custom = (id: string, typeId: string, when: string): LogEntry => ({
    id,
    kind: "custom",
    mode: "instant",
    typeId,
    at: when,
    note: "",
  });
  const entries: LogEntry[] = [
    custom("c1", "meal", at(15, 40)),
    { id: "c2", kind: "custom", mode: "timer", typeId: "bath", startedAt: at(17, 0), endedAt: at(17, 26), note: "" },
  ];
  assert.deepEqual(times(entries), { "type:meal": "há 1h46", "type:bath": "há <1min" });
  assert.deepEqual(times(entries, "en"), { "type:meal": "1h46 ago", "type:bath": "<1min ago" });
});
