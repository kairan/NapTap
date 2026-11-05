import assert from "node:assert/strict";
import { test } from "vitest";
import { emptyState } from "@/naptap/storage/storage.ts";
import { createCompletedCustomTimer, createCustomEntry, hasRunningTimer, resumeCustomTimer, runningTimer, startCustomTimer, stopCustomTimer, updateCustomEntry } from "./custom.ts";
import { addEventType, removeEventType, updateEventType } from "./event-types.ts";

const now = new Date(2026, 8, 28, 14, 30, 0);

const today = new Date(2026, 8, 28, 12, 0);

test("resumeCustomTimer reopens a stopped timer unless that type already has one open", () => {
  const typed = addEventType(emptyState(), { name: "Passeio", icon: "baby", timed: true });
  const typeId = typed.eventTypes[0]?.id;
  assert.ok(typeId);
  const started = startCustomTimer(typed, typeId, now);
  const first = started.entries[0];
  assert.ok(first);
  const stopped = stopCustomTimer(started, first.id, new Date(2026, 8, 28, 15, 0, 0));
  const resumed = resumeCustomTimer(stopped, first.id);
  assert.ok((resumed.entries[0] as { endedAt: string | null }).endedAt === null);
  const again = startCustomTimer(stopped, typeId, new Date(2026, 8, 28, 16, 0, 0));
  assert.equal(resumeCustomTimer(again, first.id), again);
});

test("a custom entry carries an amount only on a type that takes one, and refuses a bad one", () => {
  const now = new Date("2026-09-28T12:00:00.000Z");
  const at = "2026-09-28T11:00:00.000Z";
  const withTypes = addEventType(
    addEventType(emptyState(), { name: "Biberão", icon: "bottle", amount: true }),
    { name: "Banho", icon: "bath" },
  );
  const [bottle, bath] = withTypes.eventTypes;
  assert.equal(bottle?.amount, true);
  assert.equal("amount" in (bath ?? {}), false);
  const logged = createCustomEntry(
    withTypes,
    { typeId: bottle!.id, at, amount: { value: 120, unit: "ml" }, note: "" },
    now,
  );
  const entry = logged.entries[0];
  assert.deepEqual(entry?.kind === "custom" ? entry.amount : null, { value: 120, unit: "ml" });
  // A type without Montante, a value the store cannot hold, an unknown unit: refused, not repaired.
  for (const [typeId, amount] of [
    [bath!.id, { value: 1, unit: "ml" }],
    [bottle!.id, { value: 0, unit: "ml" }],
    [bottle!.id, { value: 1.005, unit: "ml" }],
    [bottle!.id, { value: 5, unit: "lb" }],
  ] as const) {
    const refused = createCustomEntry(
      withTypes,
      { typeId, at, amount: amount as unknown as { value: number; unit: "ml" }, note: "" },
      now,
    );
    assert.equal(refused, withTypes, JSON.stringify(amount));
  }
  // An edit without an amount keeps it; null clears it.
  const id = entry!.id;
  const kept = updateCustomEntry(logged, id, { at, note: "morno" }, now);
  const keptEntry = kept.entries[0];
  assert.deepEqual(keptEntry?.kind === "custom" ? keptEntry.amount : null, { value: 120, unit: "ml" });
  const cleared = updateCustomEntry(logged, id, { at, amount: null, note: "" }, now);
  assert.equal("amount" in (cleared.entries[0] ?? {}), false);
});

test("a past timed custom entry is refused on an instant type, in the future or ending before it starts", () => {
  const now = new Date("2026-09-28T12:00:00.000Z");
  const state = addEventType(
    addEventType(emptyState(), { name: "Banho", icon: "bath", timed: true }),
    { name: "Fralda extra", icon: "star" },
  );
  const [timed, instant] = state.eventTypes;
  const ok = { typeId: timed!.id, startedAt: "2026-09-28T10:00:00.000Z", endedAt: "2026-09-28T10:30:00.000Z", note: "" };
  const saved = createCompletedCustomTimer(state, ok, now);
  const entry = saved.entries[0];
  assert.ok(entry?.kind === "custom" && entry.mode === "timer");
  assert.equal(entry.endedAt, ok.endedAt);
  assert.equal(createCompletedCustomTimer(state, { ...ok, typeId: instant!.id }, now), state);
  assert.equal(createCompletedCustomTimer(state, { ...ok, endedAt: "2026-09-28T13:00:00.000Z" }, now), state);
  assert.equal(createCompletedCustomTimer(state, { ...ok, endedAt: "2026-09-28T09:00:00.000Z" }, now), state);
  assert.equal(createCompletedCustomTimer(state, { ...ok, endedAt: ok.startedAt }, now), state, "no length");
  assert.equal(
    createCompletedCustomTimer(state, { ...ok, amount: { value: 5, unit: "ml" } }, now),
    state,
    "an amount on a type without Montante",
  );
});

test("createCustomEntry logs an event for a saved type and rejects an unknown type", () => {
  const withType = addEventType(emptyState(), { name: "Banho", icon: "bath" });
  const typeId = withType.eventTypes[0]?.id;
  assert.ok(typeId);
  const logged = createCustomEntry(
    withType,
    { typeId, at: today.toISOString(), note: "  warm  " },
    today,
  );
  const entry = logged.entries[0];
  assert.equal(entry?.kind, "custom");
  if (entry?.kind !== "custom") return;
  assert.equal(entry.typeId, typeId);
  assert.equal(entry.note, "warm");
  assert.equal(
    createCustomEntry(emptyState(), { typeId: "missing", at: today.toISOString(), note: "" }, today)
      .entries.length,
    0,
  );
});

test("updateCustomEntry changes the note and removeEventType drops the type and its events", () => {
  const withType = addEventType(emptyState(), { name: "Banho", icon: "bath" });
  const typeId = withType.eventTypes[0]?.id;
  assert.ok(typeId);
  const logged = createCustomEntry(
    withType,
    { typeId, at: today.toISOString(), note: "" },
    today,
  );
  const id = logged.entries[0]?.id;
  assert.ok(id);
  const updated = updateCustomEntry(logged, id, { at: today.toISOString(), note: "done" }, today);
  const entry = updated.entries[0];
  assert.equal(entry?.kind, "custom");
  if (entry?.kind === "custom") assert.equal(entry.note, "done");
  const removed = removeEventType(updated, typeId);
  assert.equal(removed.eventTypes.length, 0);
  assert.equal(removed.entries.length, 0);
});

test("startCustomTimer opens one running entry and stopCustomTimer ends it", () => {
  const withType = addEventType(emptyState(), { name: "Passeio", icon: "baby", timed: true });
  const typeId = withType.eventTypes[0]?.id;
  assert.ok(typeId);
  const started = startCustomTimer(withType, typeId, today);
  assert.equal(startCustomTimer(started, typeId, today), started);
  const entry = started.entries[0];
  assert.equal(entry?.kind, "custom");
  if (entry?.kind !== "custom" || entry.mode !== "timer") return;
  assert.ok(entry.endedAt === null);
  const later = new Date(today.getTime() + 60_000);
  const stopped = stopCustomTimer(started, entry.id, later);
  const done = stopped.entries[0];
  if (done?.kind !== "custom" || done.mode !== "timer") {
    assert.fail("expected a timer entry");
  }
  assert.equal(done.endedAt, later.toISOString());
  assert.equal(
    createCustomEntry(withType, { typeId, at: today.toISOString(), note: "" }, today).entries.length,
    0,
  );
  const empty = emptyState();
  assert.equal(startCustomTimer(empty, typeId, today), empty);
});

test("resumeCustomTimer refuses a timer whose type no longer runs one", () => {
  const typed = addEventType(emptyState(), { name: "Passeio", icon: "walk", timed: true });
  const id = typed.eventTypes[0]!.id;
  const started = startCustomTimer(typed, id, now);
  const entryId = started.entries[0]!.id;
  const done = stopCustomTimer(started, entryId, now);
  const untimed = updateEventType(done, id, { name: "Passeio", icon: "walk", timed: false });
  assert.equal(untimed.eventTypes[0]?.timed, false);
  assert.equal(resumeCustomTimer(untimed, entryId), untimed);
  assert.notEqual(resumeCustomTimer(done, entryId), done);
});

test("runningTimer finds the unstopped timer of a type and nothing once it stops", () => {
  const typed = addEventType(emptyState(), { name: "Passeio", icon: "walk", timed: true });
  const id = typed.eventTypes[0]!.id;
  assert.ok(runningTimer(typed, id) === null);
  const running = startCustomTimer(typed, id, now);
  assert.equal(runningTimer(running, id)?.id, running.entries[0]?.id);
  assert.ok(runningTimer(running, "other") === null);
  const done = stopCustomTimer(running, running.entries[0]!.id, now);
  assert.ok(runningTimer(done, id) === null);
  assert.equal(hasRunningTimer(running, id), true);
  assert.equal(hasRunningTimer(done, id), false);
});
