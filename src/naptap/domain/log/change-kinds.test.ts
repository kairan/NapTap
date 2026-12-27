import assert from "node:assert/strict";
import { test } from "vitest";
import { emptyState } from "@/naptap/storage/storage.ts";
import { stateAfter } from "../change.ts";
import type { LogState } from "../types.ts";
import { startSide, stopBreast } from "./breast.ts";
import { resumeCustomTimer, startCustomTimer } from "./custom.ts";
import { deleteEntry } from "./entries.ts";
import { createInstant } from "./instant.ts";
import { createCompletedSleep, resumeSleep, saveSleep, startSleep, stopSleep } from "./sleep.ts";

// What each change answers says what a form does next: close on "changed" and "unchanged", say
// `problem` on "refused". These are the cases a second tap or a second tab makes.
const now = new Date(2026, 10, 17, 9, 0);
const later = new Date(2026, 10, 17, 9, 30);

function applied(state: LogState, change: ReturnType<typeof startSleep>): LogState {
  assert.equal(change.kind, "changed");
  return stateAfter(state, change);
}

test("the same tap twice is nothing to do, not a refusal", () => {
  const running = applied(emptyState(), startSleep(emptyState(), now));
  assert.deepEqual(startSleep(running, later), { kind: "unchanged" });
  const id = running.entries[0].id;
  const stopped = applied(running, stopSleep(running, id, later));
  assert.deepEqual(stopSleep(stopped, id, later), { kind: "unchanged" });
  const feeding = applied(emptyState(), startSide(emptyState(), "left", now));
  assert.deepEqual(startSide(feeding, "left", later), { kind: "unchanged" });
  const ended = applied(feeding, stopBreast(feeding, feeding.entries[0].id, later));
  assert.deepEqual(stopBreast(ended, ended.entries[0].id, later), { kind: "unchanged" });
});

test("an entry another tab removed is nothing to delete, and a refusal for the changes that edit it", () => {
  assert.deepEqual(deleteEntry(emptyState(), "gone"), { kind: "unchanged" });
  assert.deepEqual(stopSleep(emptyState(), "gone", now), { kind: "refused", problem: "log.entryGone" });
  assert.deepEqual(
    saveSleep(emptyState(), "gone", { note: "", startedAt: now.toISOString(), pauseMs: 0 }, now),
    { kind: "refused", problem: "log.entryGone" },
  );
});

test("a second running timer of one kind is refused with its reason", () => {
  const running = applied(emptyState(), startSleep(emptyState(), now));
  const old = { id: "old", kind: "sleep" as const, startedAt: new Date(2026, 10, 17, 6).toISOString(), endedAt: new Date(2026, 10, 17, 7).toISOString(), note: "" };
  const both = { ...running, entries: [...running.entries, old] };
  assert.deepEqual(resumeSleep(both, "old", later), { kind: "refused", problem: "log.otherRunning" });
  // One that already ended does not compete with it.
  assert.equal(createCompletedSleep(running, old.startedAt, old.endedAt, later).kind, "changed");
  const typed = { ...emptyState(), eventTypes: [{ id: "bath", name: "Banho", icon: "bath" as const, timed: true }] };
  const bath = applied(typed, startCustomTimer(typed, "bath", now));
  const done = { id: "done", kind: "custom" as const, mode: "timer" as const, typeId: "bath", startedAt: old.startedAt, endedAt: old.endedAt, note: "" };
  assert.deepEqual(
    resumeCustomTimer({ ...bath, entries: [...bath.entries, done] }, "done"),
    { kind: "refused", problem: "log.otherRunning" },
  );
});

test("input the log cannot hold is refused with the form's message, never stored another way", () => {
  const ahead = new Date(now.getTime() + 60_000).toISOString();
  assert.deepEqual(
    createInstant(emptyState(), { kind: "health", title: "Febre", at: ahead, note: "" }, now),
    { kind: "refused", problem: "form.timeFuture" },
  );
  assert.deepEqual(
    createInstant(emptyState(), { kind: "health", title: "  ", at: now.toISOString(), note: "" }, now),
    { kind: "refused", problem: "form.healthTitle" },
  );
  assert.deepEqual(
    createCompletedSleep(emptyState(), later.toISOString(), now.toISOString(), later),
    { kind: "refused", problem: "form.endBeforeStart" },
  );
});
