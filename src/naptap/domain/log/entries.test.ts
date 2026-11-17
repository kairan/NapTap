import assert from "node:assert/strict";
import { test } from "vitest";
import { emptyState } from "@/naptap/storage/storage.ts";
import { openSleep } from "./sleep.ts";
import type { SleepEntry } from "../types.ts";
import { deleteEntry, startSleep } from "./test-support.ts";

const now = new Date(2026, 8, 28, 14, 30, 0);

function sleepEntry(state: ReturnType<typeof startSleep>): SleepEntry {
  const entry = openSleep(state);
  assert.ok(entry);
  return entry;
}

test("deleteEntry removes the sleep", () => {
  const started = startSleep(emptyState(), now);
  const sleep = sleepEntry(started);
  const deleted = deleteEntry(started, sleep.id);
  assert.equal(deleted.entries.length, 0);
  assert.ok(openSleep(deleted) === null);
});
